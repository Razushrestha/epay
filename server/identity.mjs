import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { emailError } from "./email.mjs";
import { hashPassword, passwordPolicyError, verifyPassword } from "./passwords.mjs";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pool, initDb } from "./db.mjs";
import { rateLimit, RateLimitConfig, clearRateLimit } from "./security/rate-limit.mjs";
import { deliverCode, maskDestination } from "./mail.mjs";
import { notify } from "./notify.mjs";
import { nepalMobileDigits, normalizePhone, phoneLookupKeys } from "./phones.mjs";
import {
  companyRegError,
  docNumberError,
  panError,
  sanitizeCompanyReg,
  sanitizeDocNumber,
  sanitizePan,
  sanitizeVat,
  vatError,
} from "./kyc-docs.mjs";
import {
  addressFormatError,
  canonicalizeCity,
  canonicalizeWard,
  cityError,
  landmarkError,
  parseGeoPoint,
  streetError,
  wardError,
} from "./nepal-address.mjs";
import { reverseNominatim, searchNominatim } from "./geo-reverse.mjs";
import { bankDetailsError, parseBankDetails } from "./bank-details.mjs";
import {
  ACCOUNT_STATUSES,
  isBlockedAccountStatus,
  sameAccount,
  standingActionError,
  standingKind,
  statusForAction,
} from "./account-status.mjs";
import { handleStaffExtras } from "./staff.mjs";
import { audit, denyUnless } from "./rbac.mjs";
import { cdnify } from "./cdn.mjs";
import { evaluateUser, recordDevice } from "./trust.mjs";
import { clearAvatar, uploadAvatar } from "./upload.mjs";
import {
  beginAuthentication,
  beginRegistration,
  deletePasskey,
  finishAuthentication,
  finishRegistration,
  listPasskeys,
} from "./passkeys.mjs";
import {
  ensureM1Tables,
  handleM1Account,
  handleM1Public,
  listConsents,
  recordConsents,
  signedKycFiles,
  verifyAppleIdToken,
  verifyFacebookToken,
} from "./m1-identity.mjs";
import {
  isVerifiedFlag,
  isSocialProvider,
  socialClientId,
  socialDemoAllowed,
  socialMode,
  socialProviderConfigured,
} from "./social-config.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const kycDir = join(__dirname, "..", ".data", "kyc");
const appealsDir = join(__dirname, "..", ".data", "appeals");
mkdirSync(appealsDir, { recursive: true });
const API = "/api/v1";
const devCodes = process.env.NODE_ENV !== "production";
/**
 * Fixed test code (123456). OFF everywhere unless ALLOW_STATIC_OTP=1 is set on purpose (e.g. automated
 * tests), because it would let anyone verify, reset passwords and pass 2FA for any account.
 * Normal operation always sends a real random code by email or SMS.
 */
const staticOtpAllowed = process.env.ALLOW_STATIC_OTP === "1";
const STATIC_OTP = "123456";
const STATIC_LOGIN_OTP = STATIC_OTP;
const STATIC_OTP_PURPOSES = new Set(["login_2fa", "verify", "enroll_2fa", "reset", "change_phone", "change_email"]);
const VERIFY_OTP_SECONDS = 30;
const VERIFY_RESEND_SECONDS = 30;

function usesStaticOtp(purpose) {
  return staticOtpAllowed && STATIC_OTP_PURPOSES.has(purpose);
}

/** Personal and business storefront accounts skip OTP/2FA so QA can sign in with a password. Staff still use 2FA. */
function skipStorefrontOtp(user) {
  return Boolean(user) && !user.is_staff;
}

async function activatePendingStorefrontUser(user) {
  if (user.status !== "pending") return user;
  const verifiedCol = user.email ? "email_verified_at" : "phone_verified_at";
  await (await db()).query(
    `UPDATE users SET status = 'active', ${verifiedCol} = COALESCE(${verifiedCol}, NOW()), updated_at = NOW() WHERE id = $1`,
    [user.id],
  );
  user.status = "active";
  return user;
}

async function db() {
  if (!pool) await initDb();
  return pool;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function hashCode(code) {
  return `sha256:${sha256(String(code))}`;
}

function codesMatch(code, stored) {
  if (!stored?.startsWith("sha256:")) return false;
  const a = Buffer.from(sha256(String(code)), "hex");
  const b = Buffer.from(stored.slice(7), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buffer) {
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, "0");
    out += B32[Number.parseInt(chunk, 2)];
  }
  return out;
}

function base32Decode(text) {
  const clean = text.replace(/=+$/g, "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = "";
  for (const char of clean) {
    const index = B32.indexOf(char);
    if (index < 0) continue;
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function hotp(secret, counter) {
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac("sha1", secret).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 1_000_000).padStart(6, "0");
}

function verifyTotp(secretBase32, code) {
  const secret = base32Decode(secretBase32);
  const step = Math.floor(Date.now() / 30000);
  const given = String(code).replace(/\s/g, "");
  return [-1, 0, 1].some((delta) => hotp(secret, step + delta) === given);
}

function sellerLevel(positive, neutral, negative) {
  const total = positive + neutral + negative;
  if (total < 5) return "new";
  const rate = positive / total;
  if (total >= 50 && rate >= 0.98) return "top_rated";
  if (total >= 20 && rate >= 0.95) return "above_standard";
  return "standard";
}

function looksLikeEmail(value) {
  return value.includes("@");
}

async function findUser(identifier) {
  const { key, e164, last10 } = phoneLookupKeys(identifier);
  const { rows } = await (await db()).query(
    `SELECT u.*, p.display_name, p.first_name, p.last_name, p.country, p.bio, p.avatar_url, p.buyer_only,
            b.legal_name, b.registration_country, b.tax_id, b.website,
            t.method AS two_factor_method, t.enabled_at AS two_factor_enabled, t.secret
     FROM users u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     LEFT JOIN business_profiles b ON b.user_id = u.id
     LEFT JOIN two_factor t ON t.user_id = u.id
     WHERE u.deleted_at IS NULL
       AND (
         lower(u.email) = $1
         OR u.phone = $1
         OR ($2 <> '' AND u.phone = $2)
         OR ($3 <> '' AND right(regexp_replace(COALESCE(u.phone, ''), '\\D', '', 'g'), 10) = $3)
         OR lower(u.username) = $1
         OR u.public_id::text = $1
       )`,
    [key, e164, last10],
  );
  return rows[0] ?? null;
}

async function feedbackFor(userId) {
  const { rows } = await (await db()).query(
    `SELECT positive_count, neutral_count, negative_count FROM feedback_scores WHERE user_id = $1`,
    [userId],
  );
  return rows[0] ?? { positive_count: 0, neutral_count: 0, negative_count: 0 };
}

async function latestKyc(userId) {
  const { rows } = await (await db()).query(
    `SELECT public_id, doc_type, status, rejection_reason, created_at, reviewed_at
     FROM kyc_documents WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  return rows[0] ?? null;
}

function blankToNull(value) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length ? trimmed : null;
}

async function enableSeller(userId) {
  await (await db()).query(`UPDATE users SET is_seller = TRUE, updated_at = NOW() WHERE id = $1`, [userId]);
  await (await db()).query(`UPDATE user_profiles SET buyer_only = FALSE WHERE user_id = $1`, [userId]);
}

function kycStatusLabel(status) {
  if (status === "pending") return "Pending Review";
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Requires Additional Documents";
  return status || "Not submitted";
}

function isStaffActor(actor) {
  if (!actor) return false;
  const flag = actor.is_staff;
  if (flag === true || flag === "t" || flag === "true" || flag === 1 || flag === "1") return true;
  return String(actor.staff_role || "").trim() === "super_admin";
}

function presentAdminBank(raw) {
  const parsed = parseBankDetails(raw);
  let bankName = parsed.bankName;
  if (!bankName && raw) {
    const obj =
      typeof raw === "string"
        ? (() => {
            try {
              return JSON.parse(raw);
            } catch {
              return {};
            }
          })()
        : raw;
    bankName = String(obj?.bankName || "").trim();
  }
  if (!parsed.holderName && !bankName && !parsed.accountNumber && !parsed.branch) return null;
  return {
    holderName: parsed.holderName || null,
    bankName: bankName || null,
    accountNumber: parsed.accountNumber || null,
    branch: parsed.branch || null,
  };
}

function presentAdminAddress(row) {
  let latitude = row.address_latitude == null ? null : Number(row.address_latitude);
  let longitude = row.address_longitude == null ? null : Number(row.address_longitude);
  const listingLat = row.listing_latitude == null ? null : Number(row.listing_latitude);
  const listingLng = row.listing_longitude == null ? null : Number(row.listing_longitude);
  const parts = [row.address_line1, row.address_line2, row.address_city, row.address_region, row.address_postal, row.address_country]
    .map((part) => String(part || "").trim())
    .filter((part, index, list) => part && list.indexOf(part) === index);
  const listingLocation = String(row.listing_location || "").trim();
  if (!parts.length && listingLocation) parts.push(listingLocation);
  if (!Number.isFinite(latitude) && Number.isFinite(listingLat)) latitude = listingLat;
  if (!Number.isFinite(longitude) && Number.isFinite(listingLng)) longitude = listingLng;
  if (!parts.length && !Number.isFinite(latitude) && !Number.isFinite(longitude)) return null;
  return {
    line1: row.address_line1 || null,
    line2: row.address_line2 || null,
    city: row.address_city || null,
    region: row.address_region || null,
    postalCode: row.address_postal || null,
    country: row.address_country || null,
    label: parts.join(", ") || listingLocation || null,
    latitude: Number.isFinite(latitude) ? latitude : null,
    longitude: Number.isFinite(longitude) ? longitude : null,
    accuracy: row.address_accuracy == null ? null : Number(row.address_accuracy),
  };
}

async function withMapPin(address) {
  if (!address) return address;
  if (address.latitude != null && address.longitude != null) return address;
  const query = address.label || [address.line1, address.city, address.region, address.country].filter(Boolean).join(", ");
  if (!query) return address;
  const found = await searchNominatim(query);
  if (!found?.ok) return address;
  return { ...address, latitude: found.latitude, longitude: found.longitude };
}

function presentAdminKyc(row) {
  const name =
    [row.first_name, row.last_name].filter(Boolean).join(" ").trim() ||
    row.display_name ||
    row.legal_name ||
    row.email;
  const docNumber = decryptDocNumber(row.doc_number_encrypted);
  return {
    public_id: row.public_id,
    applicationId: row.public_id,
    doc_type: row.doc_type,
    doc_number: docNumber,
    doc_number_hidden: Boolean(row.doc_number_encrypted) && !docNumber,
    status: row.status,
    statusLabel: kycStatusLabel(row.status),
    rejection_reason: row.rejection_reason,
    created_at: row.created_at,
    reviewed_at: row.reviewed_at || null,
    email: row.email,
    phone: row.phone || null,
    username: row.username || null,
    account_type: row.account_type || null,
    user_status: row.user_status || null,
    user_id: row.user_id,
    display_name: name,
    first_name: row.first_name || null,
    last_name: row.last_name || null,
    legal_name: row.legal_name || null,
    country: row.profile_country || row.registration_country || null,
    website: row.website || null,
    pan: row.tax_id || null,
    companyRegNumber: row.company_reg_number || null,
    vatNumber: row.vat_number || null,
    bank: presentAdminBank(row.bank_details),
    address: presentAdminAddress(row),
    is_seller: Boolean(row.is_seller),
    files: signedKycFiles(row.public_id, {
      front: row.front_url,
      back: row.back_url,
      selfie: row.selfie_url,
      companyReg: row.company_reg_url,
      vatCert: row.vat_cert_url,
    }),
  };
}

async function ensureFollowsTable() {
  await (await db()).query(`
    CREATE TABLE IF NOT EXISTS seller_follows (
      follower_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seller_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      PRIMARY KEY (follower_id, seller_id)
    )
  `);
}

async function ensureStandingSchema() {
  await (await db()).query(`ALTER TABLE appeals ADD COLUMN IF NOT EXISTS evidence_url TEXT`);
  await (await db()).query(`
    DO $$ BEGIN
      ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
      ALTER TABLE users ADD CONSTRAINT users_status_check
        CHECK (status IN ('pending', 'active', 'restricted', 'suspended', 'inactive', 'blacklisted', 'under_review'));
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await (await db()).query(`
    DO $$ BEGIN
      ALTER TABLE account_actions DROP CONSTRAINT IF EXISTS account_actions_action_check;
      ALTER TABLE account_actions ADD CONSTRAINT account_actions_action_check
        CHECK (action IN ('warn', 'restrict', 'suspend', 'restore', 'inactive', 'under_review', 'blacklist'));
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
}

async function latestAction(userId) {
  const { rows } = await (await db()).query(
    `SELECT action, reason, until_at, created_at FROM account_actions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  return rows[0] ?? null;
}

function presentStanding(status, action) {
  const blocked = isBlockedAccountStatus(status);
  const kind = standingKind(action?.action);
  const restored = action?.action === "restore";
  return {
    status,
    action: restored ? null : action?.action || null,
    kind: restored ? null : kind,
    reason: restored ? null : action?.reason || null,
    untilAt: restored ? null : action?.until_at || null,
    limits: {
      canBuy: !blocked,
      canSell: !blocked,
      canBid: !blocked,
    },
    canAppeal: Boolean((blocked || action?.action === "warn") && !restored),
  };
}

function saveAppealFile(userId, dataUrl) {
  const match = String(dataUrl).match(/^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length < 32 || bytes.length > 5_000_000) return null;
  const ext = match[1].includes("png") ? "png" : match[1].includes("pdf") ? "pdf" : "jpg";
  const dir = join(appealsDir, String(userId));
  mkdirSync(dir, { recursive: true });
  const file = `evidence-${randomUUID()}.${ext}`;
  writeFileSync(join(dir, file), bytes);
  return file;
}

function publicUser(user, score, kyc, action) {
  return {
    id: user.public_id,
    username: user.username,
    email: user.email,
    phone: user.phone,
    accountType: user.account_type,
    status: user.status,
    sellerLevel: user.seller_level,
    isSeller: Boolean(user.is_seller),
    isStaff: user.is_staff,
    staffRole: user.staff_role && user.staff_role !== "none" ? user.staff_role : user.is_staff ? "support" : "none",
    displayName: blankToNull(user.display_name) || user.username || blankToNull(user.legal_name) || null,
    firstName: blankToNull(user.first_name),
    lastName: blankToNull(user.last_name),
    country: user.country,
    bio: user.bio,
    avatarUrl: cdnify(user.avatar_url) || null,
    buyerOnly: user.buyer_only,
    business: user.legal_name
      ? {
          legalName: user.legal_name,
          registrationCountry: user.registration_country,
          taxId: user.tax_id,
          website: user.website,
        }
      : null,
    emailVerified: Boolean(user.email_verified_at),
    phoneVerified: Boolean(user.phone_verified_at),
    twoFactor: user.two_factor_enabled ? user.two_factor_method : null,
    feedback: {
      positive: Number(score.positive_count),
      neutral: Number(score.neutral_count),
      negative: Number(score.negative_count),
    },
    kyc: kyc
      ? {
          id: kyc.public_id,
          type: kyc.doc_type,
          status: kyc.status,
          statusLabel: kycStatusLabel(kyc.status),
          reason: kyc.rejection_reason,
        }
      : null,
    createdAt: user.created_at,
    standing: presentStanding(user.status, action),
  };
}

async function loadPublic(user) {
  const [score, kyc, social, consents, action, bank] = await Promise.all([
    feedbackFor(user.id),
    latestKyc(user.id),
    (await db()).query(`SELECT provider FROM social_accounts WHERE user_id = $1`, [user.id]),
    listConsents(user.id).catch(() => null),
    latestAction(user.id),
    (await db()).query(
      `SELECT details FROM payout_accounts WHERE user_id = $1 ORDER BY is_default DESC, id DESC LIMIT 1`,
      [user.id],
    ),
  ]);
  return {
    ...publicUser(user, score, kyc, action),
    hasBankDetails: !bankDetailsError(bank.rows[0]?.details),
    social: social.rows.map((row) => row.provider),
    consents: consents?.currentAccepted ?? null,
    policyVersions: consents?.current ?? null,
  };
}

function deliveryFields(delivery, code) {
  const exposeCode = devCodes || (staticOtpAllowed && code === STATIC_OTP);
  return {
    sent: Boolean(delivery?.sent),
    skipped: Boolean(delivery?.skipped),
    destinationMasked: delivery?.masked,
    deliveryError: delivery?.sent ? undefined : delivery?.userMessage,
    devCode: exposeCode ? code : undefined,
  };
}

function codeTtlSeconds(purpose) {
  return purpose === "verify" && staticOtpAllowed ? VERIFY_OTP_SECONDS : 600;
}

function appOrigin(req) {
  const env = String(process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || process.env.WEBAUTHN_ORIGIN || "").replace(/\/$/, "");
  if (env) return env.replace(/:4000$/, ":3000");
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000").split(",")[0].trim();
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  return `${proto}://${host}`.replace(/:4000$/, ":3000");
}

async function issueCode(user, purpose, destination, channel, extras = {}) {
  const staticOtp = usesStaticOtp(purpose);
  const code = staticOtp ? STATIC_OTP : String(randomInt(100000, 1000000));
  const sendTo = String(extras.deliveryTo || destination || "").trim();
  const pool = await db();
  await pool.query(
    `UPDATE verification_codes
     SET expires_at = NOW()
     WHERE user_id = $1 AND purpose = $2 AND verified_at IS NULL AND expires_at > NOW()`,
    [user.id, purpose],
  );
  await pool.query(
    `INSERT INTO verification_codes (user_id, channel, purpose, destination, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + ($6 * INTERVAL '1 second'))`,
    [user.id, channel, purpose, destination, hashCode(code), codeTtlSeconds(purpose)],
  );
  if (staticOtp) {
    // Skip email/SMS while using the fixed QA code.
    return {
      code,
      delivery: {
        sent: true,
        skipped: true,
        masked: maskDestination(sendTo || destination),
      },
    };
  }
  const delivery = await deliverCode(channel, sendTo || destination, code, purpose, extras);
  if (!delivery?.sent) {
    console.error("[auth] code email did not send", purpose, delivery?.userMessage || delivery?.skipped);
  }
  return { code, delivery };
}

async function consumeCode(userId, purpose, code, expectedDestination) {
  const given = String(code ?? "").replace(/\s/g, "");
  if (usesStaticOtp(purpose) && given === STATIC_OTP) return "ok";
  const { rows } = await (await db()).query(
    `SELECT id, code_hash, attempts, expires_at, verified_at, destination
     FROM verification_codes
     WHERE user_id = $1 AND purpose = $2 AND verified_at IS NULL
     ORDER BY created_at DESC`,
    [userId, purpose],
  );
  if (!rows.length) return "missing";
  const now = Date.now();
  const live = (row) => new Date(row.expires_at).getTime() > now;
  const expected = String(expectedDestination ?? "").trim().toLowerCase();
  const match = rows.find((row) => {
    if (!codesMatch(given, row.code_hash)) return false;
    if (!expected) return true;
    return String(row.destination || "").trim().toLowerCase() === expected;
  });
  if (match) {
    if (!live(match)) return "expired";
    if (match.attempts >= 5) return "locked";
    await (await db()).query(`UPDATE verification_codes SET verified_at = NOW() WHERE id = $1`, [match.id]);
    return "ok";
  }
  const active = rows.filter(live);
  if (!active.length) return "expired";
  const unlocked = active.filter((row) => row.attempts < 5);
  if (!unlocked.length) return "locked";
  await (await db()).query(`UPDATE verification_codes SET attempts = attempts + 1 WHERE id = $1`, [unlocked[0].id]);
  return "invalid";
}

async function verifyResendWait(userId) {
  const { rows } = await (await db()).query(
    `SELECT created_at FROM verification_codes
     WHERE user_id = $1 AND purpose = 'verify'
     ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  if (!rows[0]) return 0;
  const waitMs = VERIFY_RESEND_SECONDS * 1000 - (Date.now() - new Date(rows[0].created_at).getTime());
  return waitMs > 0 ? Math.ceil(waitMs / 1000) : 0;
}

function clientMeta(req, remember) {
  const days = remember ? 30 : 1;
  const forwarded = String(req.headers["x-forwarded-for"] ?? req.headers["x-real-ip"] ?? req.socket?.remoteAddress ?? "");
  return {
    agent: String(req.headers["user-agent"] ?? "Unknown device").slice(0, 240),
    ip: forwarded.split(",")[0].trim().slice(0, 64),
    expires: new Date(Date.now() + days * 86400000).toISOString(),
  };
}

function jwtSecret() {
  return String(process.env.JWT_SECRET || process.env.SESSION_SECRET || "nexlo-dev-jwt");
}

function signSessionJwt({ sub, sid, exp }) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub,
      sid,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(new Date(exp).getTime() / 1000),
    }),
  ).toString("base64url");
  const data = `${header}.${payload}`;
  const sig = createHmac("sha256", jwtSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function readSessionJwt(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const data = `${parts[0]}.${parts[1]}`;
  const expected = createHmac("sha256", jwtSecret()).update(data).digest("base64url");
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

async function openSession(user, req, remember) {
  const sessionId = randomUUID();
  const meta = clientMeta(req, remember);
  const token = signSessionJwt({
    sub: user.public_id || user.id,
    sid: sessionId,
    exp: meta.expires,
  });
  await (await db()).query(
    `INSERT INTO auth_sessions (public_id, user_id, token_hash, user_agent, ip, remember, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [sessionId, user.id, sha256(token), meta.agent, meta.ip, Boolean(remember), meta.expires],
  );
  return token;
}

async function sessionUser(req) {
  const header = String(req.headers.authorization ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  if (token.includes(".") && !readSessionJwt(token)) return null;
  const { rows } = await (await db()).query(
    `SELECT s.id AS session_id, s.expires_at, s.revoked_at, u.*,
            u.is_staff AS is_staff, u.staff_role AS staff_role,
            p.display_name, p.first_name, p.last_name, p.country, p.bio, p.avatar_url, p.buyer_only,
            b.legal_name, b.registration_country, b.tax_id, b.website,
            t.method AS two_factor_method, t.enabled_at AS two_factor_enabled
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     LEFT JOIN business_profiles b ON b.user_id = u.id
     LEFT JOIN two_factor t ON t.user_id = u.id
     WHERE s.token_hash = $1 AND u.deleted_at IS NULL`,
    [sha256(token)],
  );
  const row = rows[0];
  if (!row || row.revoked_at || new Date(row.expires_at).getTime() < Date.now()) return null;
  await (await db()).query(`UPDATE auth_sessions SET last_seen_at = NOW() WHERE id = $1`, [row.session_id]);
  return row;
}

async function refreshStanding(user) {
  if (user.status !== "suspended" && user.status !== "restricted") return user;
  const { rows } = await (await db()).query(
    `SELECT action, until_at FROM account_actions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [user.id],
  );
  const latest = rows[0];
  if (latest?.until_at && new Date(latest.until_at).getTime() < Date.now() && latest.action !== "restore") {
    await (await db()).query(`UPDATE users SET status = 'active', updated_at = NOW() WHERE id = $1`, [user.id]);
    user.status = "active";
  }
  return user;
}

async function createChallenge(user, purpose, minutes = 10) {
  const token = randomBytes(24).toString("hex");
  await (await db()).query(
    `INSERT INTO auth_challenges (token_hash, user_id, purpose, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 minute'))`,
    [sha256(token), user.id, purpose, minutes],
  );
  return token;
}

async function readChallenge(token, purpose) {
  const { rows } = await (await db()).query(
    `SELECT c.user_id, u.public_id FROM auth_challenges c
     JOIN users u ON u.id = c.user_id
     WHERE c.token_hash = $1 AND c.purpose = $2 AND c.expires_at > NOW()`,
    [sha256(token), purpose],
  );
  return rows[0] ?? null;
}

async function expireChallenge(token, purpose) {
  await (await db()).query(
    `UPDATE auth_challenges SET expires_at = NOW() WHERE token_hash = $1 AND purpose = $2`,
    [sha256(String(token ?? "")), purpose],
  );
}

async function startTwoFactorSetup(user, requestedMethod) {
  const methodName = requestedMethod === "authenticator" ? "authenticator" : "otp";
  if (methodName === "authenticator") {
    const secret = base32Encode(randomBytes(20));
    await (await db()).query(
      `INSERT INTO two_factor (user_id, method, secret, enabled_at)
       VALUES ($1, 'authenticator', $2, NULL)
       ON CONFLICT (user_id) DO UPDATE SET method = 'authenticator', secret = $2, enabled_at = NULL, updated_at = NOW()`,
      [user.id, secret],
    );
    const label = encodeURIComponent(user.email || user.phone || "nexlo");
    return { ok: true, data: { method: "authenticator", secret, uri: `otpauth://totp/MeroAuction:${label}?secret=${secret}&issuer=MeroAuction` } };
  }
  const dest = user.email || user.phone;
  if (!dest) return { ok: false, error: "This account has no email or phone for a code" };
  const channel = user.email ? "email" : "phone";
  const issued = await issueCode(user, "enroll_2fa", dest, channel);
  await (await db()).query(
    `INSERT INTO two_factor (user_id, method, enabled_at)
     VALUES ($1, 'otp', NULL)
     ON CONFLICT (user_id) DO UPDATE SET method = 'otp', secret = NULL, enabled_at = NULL, updated_at = NOW()`,
    [user.id],
  );
  return { ok: true, data: { method: "otp", ...deliveryFields(issued.delivery, issued.code) } };
}

async function confirmTwoFactorSetup(user, code) {
  const { rows } = await (await db()).query(`SELECT method, secret FROM two_factor WHERE user_id = $1`, [user.id]);
  const factor = rows[0];
  if (!factor) return { ok: false, error: "Start two-factor setup first" };
  const matched = factor.method === "authenticator"
    ? verifyTotp(factor.secret, code)
    : (await consumeCode(user.id, "enroll_2fa", code)) === "ok";
  if (!matched) return { ok: false, error: "That code is not valid" };
  await (await db()).query(`UPDATE two_factor SET enabled_at = NOW(), updated_at = NOW() WHERE user_id = $1`, [user.id]);
  return { ok: true, method: factor.method };
}

async function recomputeLevel(sellerId) {
  const score = await feedbackFor(sellerId);
  const level = sellerLevel(
    Number(score.positive_count),
    Number(score.neutral_count),
    Number(score.negative_count),
  );
  await (await db()).query(`UPDATE users SET seller_level = $2, updated_at = NOW() WHERE id = $1`, [sellerId, level]);
  return level;
}

function kycCryptoKey() {
  return createHash("sha256")
    .update(process.env.KYC_URL_SECRET || process.env.SESSION_SECRET || process.env.JWT_SECRET || "nexlo-kyc-dev")
    .digest();
}

function encryptDocNumber(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", kycCryptoKey(), iv);
  const enc = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${enc.toString("base64url")}`;
}

function decryptDocNumber(stored) {
  const raw = String(stored || "").trim();
  if (!raw) return null;
  if (!raw.startsWith("v1:")) return raw;
  try {
    const parts = raw.split(":");
    if (parts.length !== 4) return null;
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const enc = Buffer.from(parts[3], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", kycCryptoKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function saveKycFile(userId, name, dataUrl) {
  const match = String(dataUrl).match(/^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length < 32 || bytes.length > 40 * 1024 * 1024) return null;
  const ext = mime.includes("png")
    ? "png"
    : mime.includes("webp")
      ? "webp"
      : mime.includes("gif")
        ? "gif"
        : mime.includes("heic") || mime.includes("heif")
          ? "heic"
          : mime.includes("pdf")
            ? "pdf"
            : "jpg";
  const dir = join(kycDir, String(userId));
  mkdirSync(dir, { recursive: true });
  const file = `${name}-${randomUUID()}.${ext}`;
  writeFileSync(join(dir, file), bytes);
  return file;
}

async function promoteAdmin() {
  const email = String(process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (!email) return;
  await (await db()).query(
    `UPDATE users
     SET is_staff = TRUE,
         staff_role = CASE WHEN staff_role IS NULL OR staff_role = 'none' OR staff_role = '' THEN 'super_admin' ELSE staff_role END,
         status = 'active',
         updated_at = NOW()
     WHERE lower(email) = $1`,
    [email],
  );
}

async function findSocialUser(provider, sub, email) {
  const linked = await (await db()).query(
    `SELECT user_id FROM social_accounts WHERE provider = $1 AND provider_user_id = $2`,
    [provider, sub],
  );
  if (linked.rows[0]) {
    const { rows } = await (await db()).query(
      `SELECT email, phone, public_id FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [linked.rows[0].user_id],
    );
    if (rows[0]) return findUser(rows[0].email || rows[0].phone || rows[0].public_id);
  }
  if (email) return findUser(email);
  return null;
}

/** Second step for accounts that turned on two-factor. Used by password and social sign-in. */
async function respondTwoFactorChallenge(req, res, json, user) {
  const challengeToken = await createChallenge(user, "login_2fa");
  // Storefront accounts use a fixed login OTP (no email/SMS). Staff keep real authenticator/OTP.
  if (skipStorefrontOtp(user) || user.two_factor_method === "otp") {
    const channel = user.email ? "email" : "phone";
    const issued = await issueCode(user, "login_2fa", user.email || user.phone, channel);
    return json(req, res, 200, {
      step: "challenge",
      method: "otp",
      challengeToken,
      ...deliveryFields(issued.delivery, issued.code),
    });
  }
  return json(req, res, 200, {
    step: "challenge",
    method: user.two_factor_method,
    challengeToken,
  });
}

/**
 * Verify a Google OAuth access token: it must have been issued to OUR client id (otherwise a token
 * from any other app could be replayed here), and the email on the account must be verified.
 */
async function verifyGoogleAccessToken(accessToken, clientId) {
  const info = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!info.ok) throw new Error("Google could not confirm that sign-in");
  const meta = await info.json();
  if (String(meta.aud || meta.azp || "") !== clientId) {
    throw new Error("Google token audience did not match");
  }
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("Google could not confirm that sign-in");
  return res.json();
}

async function finishSocial(req, res, json, provider, sub, email, name) {
  if (!sub) return json(req, res, 400, { error: `${provider} sign-in did not include an account id` });
  const normalizedEmail = String(email ?? "").trim().toLowerCase();
  if (normalizedEmail) {
    const mailErr = emailError(normalizedEmail);
    if (mailErr) return json(req, res, 400, { error: mailErr });
  }
  let user = await findSocialUser(provider, sub, normalizedEmail);
  if (!user) {
    if (!normalizedEmail) {
      return json(req, res, 400, { error: `${provider} did not share an email. Grant email access or register with email.` });
    }
    const { rows } = await (await db()).query(
      `INSERT INTO users (public_id, email, status, email_verified_at, account_type)
       VALUES ($1, $2, 'active', NOW(), 'individual') RETURNING id, public_id, email`,
      [randomUUID(), normalizedEmail],
    );
    await (await db()).query(`INSERT INTO user_profiles (user_id, display_name) VALUES ($1, $2)`, [
      rows[0].id,
      name || normalizedEmail.split("@")[0],
    ]);
    await (await db()).query(`INSERT INTO feedback_scores (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [rows[0].id]);
    await recordConsents(rows[0].id, ["privacy", "terms"], req).catch(() => {});
    user = await findUser(normalizedEmail);
  }
  if (user.is_staff) {
    // Staff always use the password + two-factor flow, never a social shortcut.
    return json(req, res, 403, { error: "Staff accounts must sign in with email and password." });
  }
  await refreshStanding(user);
  if (user.status === "pending") await activatePendingStorefrontUser(user);
  await (await db()).query(
    `INSERT INTO social_accounts (user_id, provider, provider_user_id, email)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (provider, provider_user_id) DO NOTHING`,
    [user.id, provider, sub, normalizedEmail || user.email],
  );
  // Anyone who turned on two-factor must still pass it when signing in with Google/Apple/Facebook.
  if (user.two_factor_enabled) return respondTwoFactorChallenge(req, res, json, user);
  const token = await openSession(user, req, true);
  return json(req, res, 200, { token, user: await loadPublic(user) });
}

export async function handleIdentity(req, res, ctx) {
  const { json, readJson, pathname, method, searchParams } = ctx;
  const inIdentity =
    pathname.startsWith(`${API}/auth`) ||
    pathname.startsWith(`${API}/account`) ||
    pathname.startsWith(`${API}/admin`) ||
    pathname.startsWith(`${API}/kyc`) ||
    pathname.startsWith(`${API}/members`);
  if (!inIdentity) return false;
  await ensureM1Tables();
  await ensureStandingSchema();
  if (await handleM1Public(req, res, ctx)) return true;
  await promoteAdmin();

  if (pathname === `${API}/auth/register` && method === "POST") {
    // Rate limit check
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_REGISTER);
    if (rateLimitResult) {
      return json(req, res, rateLimitResult.status, rateLimitResult.body, rateLimitResult.headers);
    }

    const body = await readJson(req);
    const email = String(body.email ?? "").trim().toLowerCase() || null;
    const rawPhone = String(body.phone ?? "").replace(/\s/g, "") || null;
    let phone = null;
    if (rawPhone) {
      const local = nepalMobileDigits(rawPhone);
      if (!local) {
        return json(req, res, 400, {
          error: "Enter a valid 10-digit Nepal mobile number starting with 97 or 98.",
        });
      }
      phone = `+977${local}`;
    }
    const password = String(body.password ?? "");
    const accountType = body.accountType === "business" ? "business" : "individual";
    const firstName = String(body.firstName ?? "").trim() || null;
    const lastName = String(body.lastName ?? "").trim() || null;
    const displayName = String(body.displayName ?? "").trim() || [firstName, lastName].filter(Boolean).join(" ") || null;
    const country = String(body.country ?? "").trim() || null;
    if (accountType === "individual") {
      if (!firstName) return json(req, res, 400, { error: "First name cannot be only spaces." });
      if (!lastName) return json(req, res, 400, { error: "Last name cannot be only spaces." });
    } else if (!displayName) {
      return json(req, res, 400, { error: "Business name cannot be only spaces." });
    }
    if (!email && !phone) return json(req, res, 400, { error: "Email or phone is required" });
    if (email) {
      const mailErr = emailError(email);
      if (mailErr) return json(req, res, 400, { error: mailErr });
    }
    const passwordError = passwordPolicyError(password);
    if (passwordError) return json(req, res, 400, { error: passwordError });
    if (email) {
      const takenEmail = await (await db()).query(
        `SELECT 1 FROM users WHERE lower(email) = $1 AND deleted_at IS NULL LIMIT 1`,
        [email],
      );
      if (takenEmail.rows[0]) return json(req, res, 409, { error: "Email already registered" });
    }
    if (phone) {
      const takenPhone = await (await db()).query(
        `SELECT 1 FROM users
         WHERE deleted_at IS NULL
           AND right(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g'), 10) = $1
         LIMIT 1`,
        [nepalMobileDigits(phone)],
      );
      if (takenPhone.rows[0]) return json(req, res, 409, { error: "Phone already registered" });
    }
    const client = await (await db()).connect();
    try {
      await client.query("BEGIN");
      const isSeller = false;
      const { rows } = await client.query(
        `INSERT INTO users (public_id, email, phone, password_hash, status, account_type, is_seller, email_verified_at, phone_verified_at)
         VALUES ($1, $2, $3, $4, 'pending', $5, $6, NULL, NULL)
         RETURNING id, public_id, email, phone`,
        [randomUUID(), email, phone, await hashPassword(password), accountType, isSeller],
      );
      const user = rows[0];
      await client.query(
        `INSERT INTO user_profiles (user_id, first_name, last_name, display_name, country, buyer_only)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [user.id, firstName, lastName, displayName, country, isSeller ? false : Boolean(body.buyerOnly)],
      );
      if (accountType === "business" && displayName) {
        await client.query(
          `INSERT INTO business_profiles (user_id, legal_name, registration_country) VALUES ($1, $2, $3)`,
          [user.id, displayName, country],
        );
      }
      await client.query(
        `INSERT INTO feedback_scores (user_id) VALUES ($1) ON CONFLICT DO NOTHING`,
        [user.id],
      );
      await client.query("COMMIT");
      await recordConsents(user.id, ["privacy", "terms"], req).catch(() => {});
      const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
      const risk = await evaluateUser(user.id, { kind: "register", ip, email, phone }).catch(() => null);
      if (risk?.blocked) {
        await (await db()).query(`UPDATE users SET status = 'restricted' WHERE id = $1`, [user.id]);
        return json(req, res, 201, {
          data: { id: user.public_id, skipVerify: true, review: true },
        });
      }
      await recordDevice(user.id, body.deviceHash).catch(() => {});
      const full = await findUser(email || phone);
      const destination = email || phone;
      const channel = email ? "email" : "phone";
      const issued = await issueCode(full, "verify", destination, channel);
      return json(req, res, 201, {
        data: {
          id: user.public_id,
          skipVerify: false,
          destination,
          channel,
          review: Boolean(risk?.flagged),
          expiresIn: codeTtlSeconds("verify"),
          resendAfter: VERIFY_RESEND_SECONDS,
          ...deliveryFields(issued.delivery, issued.code),
        },
      });
    } catch (err) {
      await client.query("ROLLBACK");
      if (err.code === "23505") {
        const constraint = String(err.constraint || err.detail || "");
        if (constraint.includes("email")) return json(req, res, 409, { error: "Email already registered" });
        if (constraint.includes("phone")) return json(req, res, 409, { error: "Phone already registered" });
        return json(req, res, 409, { error: "Email already registered" });
      }
      throw err;
    } finally {
      client.release();
    }
  }

  if (pathname === `${API}/auth/resend` && method === "POST") {
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_FORGOT_PASSWORD);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }

    const body = await readJson(req);
    const user = await findUser(body.identifier);
    if (!user) return json(req, res, 200, { data: { sent: true, destinationMasked: maskDestination(body.identifier) } });
    const wait = await verifyResendWait(user.id);
    if (wait > 0) {
      res.setHeader("Retry-After", String(wait));
      return json(req, res, 429, { error: "Wait before requesting a new code", retryAfter: wait });
    }
    const identifier = String(body.identifier ?? "").trim();
    const channel = looksLikeEmail(identifier) && user.email ? "email" : user.phone && !looksLikeEmail(identifier) ? "phone" : user.email ? "email" : "phone";
    const destination = channel === "phone" ? user.phone : user.email;
    if (!destination) return json(req, res, 400, { error: "This account has no email or phone" });
    const issued = await issueCode(user, "verify", destination, channel);
    return json(req, res, 200, {
      data: {
        destination,
        channel,
        expiresIn: codeTtlSeconds("verify"),
        resendAfter: VERIFY_RESEND_SECONDS,
        ...deliveryFields(issued.delivery, issued.code),
      },
    });
  }

  if (pathname === `${API}/auth/verify` && method === "POST") {
    // Rate limit check
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_VERIFY);
    if (rateLimitResult) {
      return json(req, res, rateLimitResult.status, rateLimitResult.body, rateLimitResult.headers);
    }

    const body = await readJson(req);
    const user = await findUser(body.identifier);
    if (!user) return json(req, res, 400, { error: "Account not found" });
    const result = await consumeCode(user.id, "verify", body.code);
    if (result === "expired") return json(req, res, 400, { error: "Code expired" });
    if (result !== "ok") return json(req, res, 400, { error: "That code is not valid" });
    const channel = looksLikeEmail(String(body.identifier)) ? "email_verified_at" : "phone_verified_at";
    await (await db()).query(
      `UPDATE users SET status = 'active', ${channel} = NOW(), updated_at = NOW() WHERE id = $1`,
      [user.id],
    );
    const verified = (await findUser(body.identifier)) ?? user;
    verified.status = "active";
    const token = await openSession(verified, req, true);
    return json(req, res, 200, { token, user: await loadPublic(verified) });
  }

  if (pathname === `${API}/auth/login` && method === "POST") {
    const body = await readJson(req);
    const accountKey = body.identifier ?? body.email;
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_LOGIN, accountKey);
    if (rateLimitResult) {
      return json(req, res, rateLimitResult.status, rateLimitResult.body, rateLimitResult.headers);
    }

    const user = await findUser(accountKey);
    if (!user || !(await verifyPassword(String(body.password ?? ""), user.password_hash))) {
      return json(req, res, 401, { error: "Invalid email or password" });
    }
    
    // Clear rate limit on successful authentication
    clearRateLimit(req, accountKey);
    
    await refreshStanding(user);
    if (user.status === "pending") {
      if (skipStorefrontOtp(user)) {
        await activatePendingStorefrontUser(user);
      } else {
        return json(req, res, 403, {
          error: "Verify the code we sent before signing in. Open Verify and tap Resend if it did not arrive.",
        });
      }
    }
    if (user.two_factor_enabled) {
      return respondTwoFactorChallenge(req, res, json, user);
    }
    if (!skipStorefrontOtp(user)) {
      const must2fa = user.is_seller || user.is_staff;
      if (must2fa && !user.two_factor_enabled && !(body.adminPortal && user.is_staff)) {
        const challengeToken = await createChallenge(user, "enroll_2fa", 20);
        return json(req, res, 200, { step: "enroll", challengeToken });
      }
    }
    const token = await openSession(user, req, body.remember !== false);
    return json(req, res, 200, { token, user: await loadPublic(user) });
  }

  if (pathname === `${API}/auth/passkeys/options` && method === "POST") {
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_LOGIN);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }
    const body = await readJson(req);
    const started = await beginAuthentication(req, body.identifier);
    if (started.error) return json(req, res, 400, { error: started.error });
    return json(req, res, 200, started);
  }

  if (pathname === `${API}/auth/passkeys` && method === "POST") {
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_LOGIN);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }
    const body = await readJson(req);
    const result = await finishAuthentication(req, body);
    if (!result.ok) return json(req, res, 401, { error: result.error });
    const user = result.user;
    await refreshStanding(user);
    if (user.status === "pending") {
      if (skipStorefrontOtp(user)) await activatePendingStorefrontUser(user);
      else return json(req, res, 403, { error: "Verify the code we sent before signing in." });
    }
    const token = await openSession(user, req, true);
    return json(req, res, 200, { token, user: await loadPublic(user) });
  }

  if (pathname === `${API}/auth/2fa` && method === "POST") {
    // Rate limit check
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_2FA);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }

    const body = await readJson(req);
    const challenge = await readChallenge(body.challengeToken, "login_2fa");
    if (!challenge) return json(req, res, 400, { error: "That sign-in challenge expired" });
    const user = await findUser(challenge.public_id);
    const given = String(body.code ?? "").replace(/\s/g, "");
    let ok = false;
    if (skipStorefrontOtp(user) || user.two_factor_method === "otp") {
      ok = (staticOtpAllowed && given === STATIC_LOGIN_OTP) || (await consumeCode(user.id, "login_2fa", given)) === "ok";
    } else if (user.two_factor_method === "authenticator") {
      ok = verifyTotp(user.secret ?? "", given);
    } else {
      ok = (await consumeCode(user.id, "login_2fa", given)) === "ok";
    }
    if (!ok) return json(req, res, 401, { error: "That code is not valid" });
    const full = await findUser(user.email || user.phone);
    const token = await openSession(full, req, true);
    return json(req, res, 200, { token, user: await loadPublic(full) });
  }

  if (pathname === `${API}/auth/2fa/enroll/start` && method === "POST") {
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_2FA);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }
    const body = await readJson(req);
    const challenge = await readChallenge(body.challengeToken, "enroll_2fa");
    if (!challenge) return json(req, res, 400, { error: "That sign-in challenge expired. Sign in again." });
    const user = await findUser(challenge.public_id);
    if (!user) return json(req, res, 400, { error: "That sign-in challenge expired. Sign in again." });
    if (user.two_factor_enabled) return json(req, res, 400, { error: "Two-factor is already on. Sign in again." });
    const started = await startTwoFactorSetup(user, body.method);
    if (!started.ok) return json(req, res, 400, { error: started.error });
    return json(req, res, 200, { data: started.data });
  }

  if (pathname === `${API}/auth/2fa/enroll/confirm` && method === "POST") {
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_2FA);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }
    const body = await readJson(req);
    const challenge = await readChallenge(body.challengeToken, "enroll_2fa");
    if (!challenge) return json(req, res, 400, { error: "That sign-in challenge expired. Sign in again." });
    const user = await findUser(challenge.public_id);
    if (!user) return json(req, res, 400, { error: "That sign-in challenge expired. Sign in again." });
    const confirmed = await confirmTwoFactorSetup(user, body.code);
    if (!confirmed.ok) return json(req, res, 400, { error: confirmed.error });
    await expireChallenge(body.challengeToken, "enroll_2fa");
    const full = await findUser(user.email || user.phone || user.public_id);
    const token = await openSession(full, req, body.remember !== false);
    return json(req, res, 200, { token, user: await loadPublic(full), data: { enabled: confirmed.method } });
  }

  if (pathname === `${API}/auth/social/config` && method === "GET") {
    // Client ids are public. Sending them here means the web app does not need NEXT_PUBLIC_* rebuilds.
    return json(req, res, 200, {
      data: {
        google: socialMode("google"),
        apple: socialMode("apple"),
        facebook: socialMode("facebook"),
      },
      clientIds: {
        google: socialClientId("google"),
        apple: socialClientId("apple"),
        facebook: socialClientId("facebook"),
      },
      appleRedirectUri: process.env.APPLE_REDIRECT_URI || "",
    });
  }

  if (pathname === `${API}/auth/social/demo` && method === "POST") {
    const body = await readJson(req);
    const provider = String(body.provider ?? "").trim().toLowerCase();
    if (!isSocialProvider(provider)) {
      return json(req, res, 400, { error: "Choose Google, Apple, or Facebook." });
    }
    if (!socialDemoAllowed(provider)) {
      return json(req, res, 403, {
        error: `${provider} demo sign-in is disabled. Configure the live ${provider} app credentials.`,
      });
    }
    const email = String(body.email ?? "").trim().toLowerCase();
    const mailErr = emailError(email);
    if (mailErr) return json(req, res, 400, { error: mailErr });
    const name = String(body.name ?? "").trim() || email.split("@")[0];
    const sub = `demo:${provider}:${email}`;
    return await finishSocial(req, res, json, provider, sub, email, name);
  }

  if (pathname === `${API}/auth/google` && method === "POST") {
    const body = await readJson(req);
    const clientId = socialClientId("google");
    if (!clientId) return json(req, res, 503, { error: "Google sign-in is not set up yet." });
    try {
      let profile;
      if (body.idToken) {
        const info = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.idToken)}`,
        );
        if (!info.ok) return json(req, res, 401, { error: "Google could not confirm that sign-in" });
        profile = await info.json();
        if (profile.aud !== clientId) {
          return json(req, res, 401, { error: "Google token audience did not match" });
        }
      } else if (body.accessToken) {
        profile = await verifyGoogleAccessToken(body.accessToken, clientId);
      } else {
        return json(req, res, 400, { error: "Google sign-in requires a Google ID token or access token" });
      }
      if (!isVerifiedFlag(profile.email_verified)) {
        return json(req, res, 401, { error: "Your Google email address is not verified." });
      }
      const email = String(profile.email ?? "").toLowerCase();
      const name = profile.name || email;
      const sub = profile.sub;
      if (!email || !sub) return json(req, res, 400, { error: "A Google email is required" });
      return await finishSocial(req, res, json, "google", String(sub), email, name);
    } catch (err) {
      return json(req, res, 401, { error: err instanceof Error ? err.message : "Google could not confirm that sign-in" });
    }
  }

  if (pathname === `${API}/auth/apple` && method === "POST") {
    const body = await readJson(req);
    if (!body.idToken) return json(req, res, 400, { error: "Apple sign-in requires an identity token" });
    if (!socialClientId("apple")) return json(req, res, 503, { error: "Apple sign-in is not set up yet." });
    try {
      const profile = await verifyAppleIdToken(body.idToken);
      // Only trust the email inside Apple's signed token, never one sent by the browser.
      const email = String(profile.email || "").trim().toLowerCase();
      if (email && !isVerifiedFlag(profile.email_verified)) {
        return json(req, res, 401, { error: "Your Apple email address is not verified." });
      }
      const name = String(body.name || "").trim().slice(0, 80) || email.split("@")[0] || "Apple user";
      return await finishSocial(req, res, json, "apple", String(profile.sub), email, name);
    } catch (err) {
      return json(req, res, 401, { error: err instanceof Error ? err.message : "Apple could not confirm that sign-in" });
    }
  }

  if (pathname === `${API}/auth/facebook` && method === "POST") {
    const body = await readJson(req);
    if (!body.accessToken) return json(req, res, 400, { error: "Facebook sign-in requires an access token" });
    if (!socialProviderConfigured("facebook")) {
      return json(req, res, 503, { error: "Facebook sign-in is not set up yet." });
    }
    try {
      const profile = await verifyFacebookToken(body.accessToken);
      const email = String(profile.email || "").trim().toLowerCase();
      const name = String(profile.name || email || "Facebook user").trim();
      return await finishSocial(req, res, json, "facebook", String(profile.id), email, name);
    } catch (err) {
      return json(req, res, 401, { error: err instanceof Error ? err.message : "Facebook could not confirm that sign-in" });
    }
  }

  if (pathname === `${API}/auth/forgot` && method === "POST") {
    // Rate limit check
    const rateLimitResult = rateLimit(req, RateLimitConfig.AUTH_FORGOT_PASSWORD);
    if (rateLimitResult) {
      if (rateLimitResult.headers) {
        Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      }
      return json(req, res, rateLimitResult.status, rateLimitResult.body);
    }

    const body = await readJson(req);
    const user = await findUser(body.identifier);
    if (!user) return json(req, res, 200, { data: { sent: true } });
    const typedEmail = looksLikeEmail(String(body.identifier || ""));
    let channel = typedEmail && user.email ? "email" : user.phone && !typedEmail ? "phone" : user.email ? "email" : "phone";
    let destination = channel === "phone" ? user.phone : user.email;
    if (!destination) return json(req, res, 400, { error: "This account has no email or phone to reset with" });

    async function sendReset(ch, dest) {
      const resetToken = ch === "email" ? await createChallenge(user, "reset", 30) : null;
      const resetUrl = resetToken ? `${appOrigin(req)}/reset?token=${encodeURIComponent(resetToken)}` : null;
      const issued = await issueCode(user, "reset", dest, ch, { resetUrl });
      return { issued, resetUrl };
    }

    let { issued, resetUrl } = await sendReset(channel, destination);
    if (!issued.delivery?.sent && channel === "phone" && user.email) {
      channel = "email";
      destination = user.email;
      ({ issued, resetUrl } = await sendReset(channel, destination));
    }

    return json(req, res, 200, {
      data: {
        destination,
        ...(devCodes && resetUrl ? { resetUrl } : {}),
        ...deliveryFields(issued.delivery, issued.code),
      },
    });
  }

  if (pathname === `${API}/auth/reset` && method === "POST") {
    const body = await readJson(req);
    const passwordError = passwordPolicyError(body.password);
    if (passwordError) return json(req, res, 400, { error: passwordError });
    let user = null;
    if (body.token) {
      const challenge = await readChallenge(body.token, "reset");
      if (!challenge) return json(req, res, 400, { error: "This reset link is invalid or has expired" });
      user = await findUser(challenge.public_id);
      await expireChallenge(body.token, "reset");
    } else {
      user = await findUser(body.identifier);
      if (!user) return json(req, res, 400, { error: "Account not found" });
      const result = await consumeCode(user.id, "reset", body.code);
      if (result === "expired") return json(req, res, 400, { error: "This reset link is invalid or has expired" });
      if (result !== "ok") return json(req, res, 400, { error: "That code is not valid" });
    }
    if (!user) return json(req, res, 400, { error: "Account not found" });
    await (await db()).query(`UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1`, [
      user.id,
      await hashPassword(String(body.password)),
    ]);
    await (await db()).query(`UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [user.id]);
    return json(req, res, 200, { data: { reset: true } });
  }

  const actor = await sessionUser(req);
  if (!actor && pathname.startsWith(`${API}/account`)) return json(req, res, 401, { error: "Sign in required" });
  if (!actor && pathname.startsWith(`${API}/admin`)) return json(req, res, 401, { error: "Sign in required" });
  if (actor) {
    await handleM1Account(req, res, ctx, actor);
    if (res.headersSent) return true;
  }

  if (pathname === `${API}/account` && method === "GET") {
    await refreshStanding(actor);
    return json(req, res, 200, { user: await loadPublic(actor) });
  }

  const followMatch = pathname.match(new RegExp(`^${API}/account/follow/(\\d+)$`));
  if (followMatch && method === "GET") {
    await ensureFollowsTable();
    const { rows } = await (await db()).query(
      `SELECT 1 FROM seller_follows WHERE follower_id = $1 AND seller_id = $2 LIMIT 1`,
      [actor.id, Number(followMatch[1])],
    );
    return json(req, res, 200, { following: Boolean(rows[0]) });
  }

  if (pathname === `${API}/account/follow` && method === "POST") {
    const body = await readJson(req);
    const sellerId = Number(body.sellerId);
    if (!sellerId) return json(req, res, 400, { error: "Seller is required" });
    if (sellerId === Number(actor.id)) return json(req, res, 400, { error: "You cannot follow yourself" });
    await ensureFollowsTable();
    await (await db()).query(
      `INSERT INTO seller_follows (follower_id, seller_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [actor.id, sellerId],
    );
    return json(req, res, 200, { following: true });
  }

  if (pathname === `${API}/account/follow` && method === "DELETE") {
    const body = await readJson(req);
    const sellerId = Number(body.sellerId);
    await ensureFollowsTable();
    await (await db()).query(`DELETE FROM seller_follows WHERE follower_id = $1 AND seller_id = $2`, [actor.id, sellerId]);
    return json(req, res, 200, { following: false });
  }

  if (pathname === `${API}/account/profile/avatar` && method === "POST") {
    const result = await uploadAvatar(req, actor.id);
    if (result.status >= 400) return json(req, res, result.status, result.body);
    const fresh = await findUser(actor.email || actor.phone || actor.public_id);
    return json(req, res, 200, { user: await loadPublic(fresh), avatarUrl: result.body.avatarUrl });
  }

  if (pathname === `${API}/account/profile/avatar` && method === "DELETE") {
    await clearAvatar(actor.id);
    const fresh = await findUser(actor.email || actor.phone || actor.public_id);
    return json(req, res, 200, { user: await loadPublic(fresh), avatarUrl: null });
  }

  if (pathname === `${API}/account/profile` && method === "PATCH") {
    const body = await readJson(req);
    if (body.clearAvatar === true) {
      await clearAvatar(actor.id);
    }
    const firstName = body.firstName != null ? blankToNull(body.firstName) : null;
    const lastName = body.lastName != null ? blankToNull(body.lastName) : null;
    const displayName = body.displayName != null ? blankToNull(body.displayName) : null;
    const bio = body.bio != null ? blankToNull(body.bio) : null;
    const place = blankToNull(body.address ?? body.city ?? null);
    const country = body.country != null ? blankToNull(body.country) : place;
    const location = country || place;
    await (await db()).query(
      `INSERT INTO user_profiles (user_id, first_name, last_name, display_name, bio, country)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE SET
         first_name = COALESCE($2, user_profiles.first_name),
         last_name = COALESCE($3, user_profiles.last_name),
         display_name = COALESCE($4, user_profiles.display_name),
         bio = COALESCE($5, user_profiles.bio),
         country = COALESCE($6, user_profiles.country)`,
      [actor.id, firstName, lastName, displayName, bio, location],
    );
    if (place || country) {
      const ownerName =
        [firstName, lastName].filter(Boolean).join(" ").trim() ||
        displayName ||
        actor.display_name ||
        actor.email ||
        "Account";
      const city = place || country;
      const existing = await (await db()).query(
        `SELECT public_id FROM addresses WHERE user_id = $1 ORDER BY is_default_shipping DESC, created_at LIMIT 1`,
        [actor.id],
      );
      if (existing.rows[0]) {
        await (await db()).query(
          `UPDATE addresses
           SET full_name = $3, line1 = $4, city = $4, country = COALESCE($5, country, 'Nepal'), is_default_shipping = TRUE
           WHERE public_id = $1 AND user_id = $2`,
          [existing.rows[0].public_id, actor.id, ownerName, city, country || "Nepal"],
        );
      } else {
        await (await db()).query(
          `INSERT INTO addresses (
             public_id, user_id, label, full_name, phone, line1, city, country,
             is_default_shipping, is_default_billing
           ) VALUES ($1,$2,'Home',$3,$4,$5,$5,$6, TRUE, TRUE)`,
          [randomUUID(), actor.id, ownerName, actor.phone, city, country || "Nepal"],
        );
      }
    }
    if (body.email != null && String(body.email).trim()) {
      const next = String(body.email).trim().toLowerCase();
      if (next !== String(actor.email || "").trim().toLowerCase()) {
        return json(req, res, 400, {
          error: "Change your email from the Email address section. We send a 6-digit code to your current email first.",
        });
      }
    }
    if (body.phone != null && String(body.phone).trim()) {
      const phone = normalizePhone(body.phone);
      if (!phone) {
        return json(req, res, 400, {
          error: "Enter a valid 10-digit Nepal mobile number starting with 97 or 98.",
        });
      }
      if (phone !== normalizePhone(actor.phone)) {
        return json(req, res, 400, {
          error: "Change your phone number from the Phone number section. We email a 6-digit code to confirm it. It is not sent by SMS.",
        });
      }
    }
    if (typeof body.username === "string") {
      const username = body.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 32);
      if (username.length >= 3) {
        await (await db()).query(`UPDATE users SET username = $2, updated_at = NOW() WHERE id = $1`, [actor.id, username]);
      }
    }
    if (body.accountType === "business" || body.accountType === "individual") {
      await (await db()).query(
        `UPDATE users
         SET account_type = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [actor.id, body.accountType],
      );
      if (body.accountType === "business") {
        await (await db()).query(`UPDATE user_profiles SET buyer_only = FALSE WHERE user_id = $1`, [actor.id]);
      }
    }
    if (body.business) {
      await (await db()).query(
        `INSERT INTO business_profiles (user_id, legal_name, registration_country, tax_id, website)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id) DO UPDATE
         SET legal_name = EXCLUDED.legal_name,
             registration_country = EXCLUDED.registration_country,
             tax_id = EXCLUDED.tax_id,
             website = EXCLUDED.website,
             updated_at = NOW()`,
        [
          actor.id,
          String(body.business.legalName ?? actor.display_name ?? "Business"),
          body.business.registrationCountry ?? null,
          body.business.taxId ?? null,
          body.business.website ?? null,
        ],
      );
    }
    const fresh = await findUser(actor.email || actor.phone || actor.public_id);
    return json(req, res, 200, { user: await loadPublic(fresh) });
  }

  if (pathname === `${API}/account/email/start` && method === "POST") {
    const body = await readJson(req);
    const email = String(body.email ?? "").trim().toLowerCase();
    const mailErr = emailError(email);
    if (mailErr) return json(req, res, 400, { error: mailErr });
    const current = String(actor.email || "").trim().toLowerCase();
    if (!current) {
      return json(req, res, 400, {
        error: "This account has no current email. Add one from support before you can change it here.",
      });
    }
    if (email === current) {
      return json(req, res, 400, { error: "That is already your email address." });
    }
    const taken = await (await db()).query(
      `SELECT id FROM users WHERE lower(email) = $1 AND id <> $2 AND deleted_at IS NULL LIMIT 1`,
      [email, actor.id],
    );
    if (taken.rows[0]) return json(req, res, 409, { error: "That email is already in use." });
    const issued = await issueCode(actor, "change_email", email, "email", {
      deliveryTo: current,
      detail: `You asked to change the email on this MeroAuction account to ${maskDestination(email, "email")}. Enter this code on MeroAuction. After it is accepted, the new address is saved and marked verified.`,
    });
    if (!issued.delivery?.sent) {
      return json(req, res, 503, {
        error: issued.delivery?.userMessage || "We could not email the confirmation code. Try again in a moment.",
      });
    }
    return json(req, res, 200, {
      data: {
        email,
        channel: "email",
        ...deliveryFields(issued.delivery, issued.code),
      },
    });
  }

  if (pathname === `${API}/account/email/confirm` && method === "POST") {
    const body = await readJson(req);
    const email = String(body.email ?? "").trim().toLowerCase();
    const mailErr = emailError(email);
    if (mailErr) return json(req, res, 400, { error: mailErr });
    const result = await consumeCode(actor.id, "change_email", body.code, email);
    if (result !== "ok") {
      return json(req, res, 400, {
        error: staticOtpAllowed ? "That code is not valid. Use 123456." : "That code is not valid or has expired.",
      });
    }
    try {
      await (await db()).query(
        `UPDATE users SET email = $2, email_verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [actor.id, email],
      );
    } catch (err) {
      if (err.code === "23505") return json(req, res, 409, { error: "That email is already in use." });
      throw err;
    }
    const fresh = await findUser(email || actor.phone || actor.public_id);
    return json(req, res, 200, { user: await loadPublic(fresh) });
  }

  if (pathname === `${API}/account/phone/start` && method === "POST") {
    const body = await readJson(req);
    const phone = normalizePhone(body.phone);
    if (!phone) {
      return json(req, res, 400, {
        error: "Enter a valid 10-digit Nepal mobile number starting with 97 or 98.",
      });
    }
    if (phone === normalizePhone(actor.phone)) {
      return json(req, res, 400, { error: "That is already your phone number." });
    }
    const taken = await (await db()).query(`SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1`, [phone, actor.id]);
    if (taken.rows[0]) return json(req, res, 409, { error: "That phone number is already in use." });
    const email = String(actor.email || "").trim().toLowerCase();
    if (!email) {
      return json(req, res, 400, {
        error: "Add an email to this account first. The phone-change code is sent by email, not SMS.",
      });
    }
    const issued = await issueCode(actor, "change_phone", email, "email", {
      detail: `You asked to ${actor.phone ? "change" : "add"} the phone number on this account to ${maskDestination(phone, "phone")}. Enter this code on MeroAuction to confirm. This code is never sent by SMS.`,
    });
    if (!issued.delivery?.sent) {
      return json(req, res, 503, {
        error: issued.delivery?.userMessage || "We could not email the confirmation code. Try again in a moment.",
      });
    }
    return json(req, res, 200, {
      data: {
        phone,
        channel: "email",
        ...deliveryFields(issued.delivery, issued.code),
      },
    });
  }

  if (pathname === `${API}/account/phone/confirm` && method === "POST") {
    const body = await readJson(req);
    const phone = normalizePhone(body.phone);
    if (!phone) {
      return json(req, res, 400, {
        error: "Enter a valid 10-digit Nepal mobile number starting with 97 or 98.",
      });
    }
    const result = await consumeCode(actor.id, "change_phone", body.code);
    if (result !== "ok") return json(req, res, 400, { error: staticOtpAllowed ? "That code is not valid. Use 123456." : "That code is not valid or has expired." });
    try {
      await (await db()).query(
        `UPDATE users SET phone = $2, phone_verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [actor.id, phone],
      );
    } catch (err) {
      if (err.code === "23505") return json(req, res, 409, { error: "That phone number is already in use." });
      throw err;
    }
    const fresh = await findUser(actor.email || phone || actor.public_id);
    return json(req, res, 200, { user: await loadPublic(fresh) });
  }

  if (pathname === `${API}/account/geo/reverse` && method === "GET") {
    const limited = rateLimit(req, RateLimitConfig.GEO_REVERSE);
    if (limited) return json(req, res, limited.status, limited.body, limited.headers);
    const geo = parseGeoPoint(searchParams?.get("lat"), searchParams?.get("lng"));
    if (!geo.ok || !geo.value) return json(req, res, 400, { error: geo.error || "Turn on location and try again." });
    try {
      const result = await reverseNominatim(geo.value.latitude, geo.value.longitude);
      if (!result.ok) return json(req, res, 502, { error: result.error });
      return json(req, res, 200, { data: result.place });
    } catch {
      return json(req, res, 502, { error: "Could not read a street for this pin." });
    }
  }

  if (pathname === `${API}/account/addresses` && method === "GET") {
    const { rows } = await (await db()).query(
      `SELECT public_id, label, full_name, phone, line1, line2, city, region, postal_code, country,
              latitude, longitude, geo_accuracy, geo_captured_at,
              is_default_shipping, is_default_billing
       FROM addresses WHERE user_id = $1 ORDER BY is_default_shipping DESC, created_at`,
      [actor.id],
    );
    return json(req, res, 200, { data: rows, addresses: rows });
  }

  if (pathname === `${API}/account/addresses` && method === "POST") {
    const body = await readJson(req);
    const geo = parseGeoPoint(body.latitude, body.longitude, body.accuracy);
    if (!geo.ok) {
      return json(req, res, 400, { error: geo.error });
    }
    const formatIssue = addressFormatError({
      fullName: body.fullName,
      line1: body.line1,
      line2: body.line2,
      city: body.city,
      region: body.region,
      latitude: geo.value?.latitude,
      longitude: geo.value?.longitude,
    });
    if (formatIssue) {
      return json(req, res, 400, { error: formatIssue });
    }
    if (body.defaultShipping) {
      await (await db()).query(`UPDATE addresses SET is_default_shipping = FALSE WHERE user_id = $1`, [actor.id]);
    }
    if (body.defaultBilling) {
      await (await db()).query(`UPDATE addresses SET is_default_billing = FALSE WHERE user_id = $1`, [actor.id]);
    }
    const street = String(body.line1).trim().replace(/\s+/g, " ");
    const landmark = String(body.line2 ?? "").trim().replace(/\s+/g, " ");
    const { rows } = await (await db()).query(
      `INSERT INTO addresses (
         public_id, user_id, label, full_name, phone, line1, line2, city, region, postal_code, country,
         latitude, longitude, geo_accuracy, geo_captured_at,
         is_default_shipping, is_default_billing
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING public_id`,
      [
        randomUUID(),
        actor.id,
        body.label ?? null,
        String(body.fullName).trim(),
        body.phone ?? null,
        street,
        landmark || null,
        canonicalizeCity(body.city),
        canonicalizeWard(body.region),
        body.postalCode ?? null,
        "Nepal",
        geo.value?.latitude ?? null,
        geo.value?.longitude ?? null,
        geo.value?.accuracy ?? null,
        geo.value ? new Date() : null,
        Boolean(body.defaultShipping),
        Boolean(body.defaultBilling),
      ],
    );
    return json(req, res, 201, { data: rows[0] });
  }

  const addressMatch = pathname.match(new RegExp(`^${API}/account/addresses/([^/]+)$`));
  if (addressMatch && method === "DELETE") {
    await (await db()).query(`DELETE FROM addresses WHERE public_id = $1 AND user_id = $2`, [addressMatch[1], actor.id]);
    return json(req, res, 200, { data: { removed: true } });
  }
  if (addressMatch && method === "PATCH") {
    const body = await readJson(req);
    if (body.line1 != null) {
      const issue = streetError(body.line1, { hasPin: body.latitude != null && body.longitude != null });
      if (issue) return json(req, res, 400, { error: issue });
    }
    if (body.line2 != null) {
      const issue = landmarkError(body.line2);
      if (issue) return json(req, res, 400, { error: issue });
    }
    if (body.city != null) {
      const issue = cityError(body.city);
      if (issue) return json(req, res, 400, { error: issue });
    }
    if (body.region != null) {
      const issue = wardError(body.region);
      if (issue) return json(req, res, 400, { error: issue });
    }
    const geo = body.latitude != null || body.longitude != null
      ? parseGeoPoint(body.latitude, body.longitude, body.accuracy)
      : { ok: true, value: null };
    if (!geo.ok) return json(req, res, 400, { error: geo.error });
    if (body.defaultShipping) {
      await (await db()).query(`UPDATE addresses SET is_default_shipping = FALSE WHERE user_id = $1`, [actor.id]);
    }
    if (body.defaultBilling) {
      await (await db()).query(`UPDATE addresses SET is_default_billing = FALSE WHERE user_id = $1`, [actor.id]);
    }
    const street = body.line1 != null ? String(body.line1).trim().replace(/\s+/g, " ") : null;
    const landmark = body.line2 != null ? String(body.line2).trim().replace(/\s+/g, " ") : null;
    await (await db()).query(
      `UPDATE addresses SET
         label = COALESCE($3, label),
         full_name = COALESCE($4, full_name),
         phone = COALESCE($5, phone),
         line1 = COALESCE($6, line1),
         line2 = CASE WHEN $14 THEN $7 ELSE line2 END,
         city = COALESCE($8, city),
         region = COALESCE($9, region),
         postal_code = COALESCE($10, postal_code),
         country = COALESCE($11, country),
         latitude = COALESCE($15, latitude),
         longitude = COALESCE($16, longitude),
         geo_accuracy = COALESCE($17, geo_accuracy),
         geo_captured_at = CASE WHEN $15 IS NOT NULL THEN NOW() ELSE geo_captured_at END,
         is_default_shipping = CASE WHEN $12 THEN TRUE ELSE is_default_shipping END,
         is_default_billing = CASE WHEN $13 THEN TRUE ELSE is_default_billing END
       WHERE public_id = $1 AND user_id = $2`,
      [
        addressMatch[1],
        actor.id,
        body.label ?? null,
        body.fullName != null ? String(body.fullName).trim() : null,
        body.phone ?? null,
        street,
        landmark || null,
        body.city != null ? canonicalizeCity(body.city) : null,
        body.region != null ? canonicalizeWard(body.region) : null,
        body.postalCode ?? null,
        body.country != null ? "Nepal" : null,
        Boolean(body.defaultShipping),
        Boolean(body.defaultBilling),
        body.line2 != null,
        geo.value?.latitude ?? null,
        geo.value?.longitude ?? null,
        geo.value?.accuracy ?? null,
      ],
    );
    return json(req, res, 200, { data: { updated: true } });
  }

  if (pathname === `${API}/account/password` && method === "POST") {
    const body = await readJson(req);
    if (!(await verifyPassword(String(body.currentPassword ?? ""), actor.password_hash))) {
      return json(req, res, 400, { error: "Current password is not correct" });
    }
    const passwordError = passwordPolicyError(body.password);
    if (passwordError) return json(req, res, 400, { error: passwordError });
    await (await db()).query(`UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1`, [
      actor.id,
      await hashPassword(String(body.password)),
    ]);
    return json(req, res, 200, { data: { updated: true } });
  }

  if (pathname === `${API}/account/sessions` && method === "GET") {
    const current = sha256(String(req.headers.authorization ?? "").slice(7));
    const { rows } = await (await db()).query(
      `SELECT public_id, user_agent, ip, created_at, last_seen_at, token_hash = $2 AS current
       FROM auth_sessions
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY last_seen_at DESC`,
      [actor.id, current],
    );
    return json(req, res, 200, { data: rows });
  }

  const sessionMatch = pathname.match(new RegExp(`^${API}/account/sessions/([^/]+)$`));
  if (sessionMatch && method === "DELETE") {
    const current = sha256(String(req.headers.authorization ?? "").slice(7));
    const { rows } = await (await db()).query(
      `SELECT public_id, token_hash FROM auth_sessions
       WHERE public_id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > NOW()`,
      [sessionMatch[1], actor.id],
    );
    const target = rows[0];
    if (!target) return json(req, res, 404, { error: "That session is no longer active" });
    if (target.token_hash === current) {
      return json(req, res, 400, { error: "You cannot revoke this device. Sign out instead." });
    }
    await (await db()).query(`DELETE FROM auth_sessions WHERE public_id = $1 AND user_id = $2`, [target.public_id, actor.id]);
    return json(req, res, 200, { data: { revoked: true, public_id: target.public_id } });
  }

  if (pathname === `${API}/account/passkeys` && method === "GET") {
    return json(req, res, 200, { data: await listPasskeys(actor.id) });
  }

  if (pathname === `${API}/account/passkeys/options` && method === "POST") {
    return json(req, res, 200, await beginRegistration(req, actor));
  }

  if (pathname === `${API}/account/passkeys` && method === "POST") {
    const body = await readJson(req);
    const result = await finishRegistration(req, actor, body);
    if (!result.ok) return json(req, res, 400, { error: result.error });
    return json(req, res, 201, { data: { saved: true } });
  }

  const passkeyMatch = pathname.match(new RegExp(`^${API}/account/passkeys/(\\d+)$`));
  if (passkeyMatch && method === "DELETE") {
    const removed = await deletePasskey(actor.id, passkeyMatch[1]);
    if (!removed) return json(req, res, 404, { error: "Passkey not found" });
    return json(req, res, 200, { data: { removed: true } });
  }

  if (pathname === `${API}/account/2fa/start` && method === "POST") {
    const body = await readJson(req);
    const started = await startTwoFactorSetup(actor, body.method);
    if (!started.ok) return json(req, res, 400, { error: started.error });
    return json(req, res, 200, { data: started.data });
  }

  if (pathname === `${API}/account/2fa/confirm` && method === "POST") {
    const body = await readJson(req);
    const confirmed = await confirmTwoFactorSetup(actor, body.code);
    if (!confirmed.ok) return json(req, res, 400, { error: confirmed.error });
    return json(req, res, 200, { data: { enabled: confirmed.method } });
  }

  if (pathname === `${API}/account/seller` && method === "POST") {
    const latest = await latestKyc(actor.id);
    if (latest?.status !== "approved") {
      return json(req, res, 403, {
        error: "Admin must verify your seller account before you can list. Apply from Account → Selling and wait for the approval email.",
      });
    }
    await enableSeller(actor.id);
    return json(req, res, 200, {
      data: { isSeller: true, twoFactorRequired: !actor.two_factor_enabled },
    });
  }

  if (pathname === `${API}/account/kyc` && method === "POST") {
    const body = await readJson(req);
    const docType = String(body.docType || "citizenship").toLowerCase();
    if (!["citizenship", "passport", "nid"].includes(docType)) {
      return json(req, res, 400, { error: "Use Nepali citizenship, NID, or a passport" });
    }
    const latest = await latestKyc(actor.id);
    if (latest?.status === "approved") {
      return json(req, res, 409, { error: "Your identity is already verified" });
    }
    if (latest?.status === "pending") {
      return json(req, res, 409, { error: "Your application is already pending review" });
    }
    const pan = sanitizePan(body.pan || body.vatNumber || body.taxId || "");
    const docNumber = sanitizeDocNumber(docType, body.docNumber || body.citizenshipNumber || "");
    const legalName = String(body.legalName || body.fullName || actor.display_name || "").trim();
    const submittedFullName = String(body.fullName || "").trim();
    if (!legalName) return json(req, res, 400, { error: "Enter your name or business legal name" });
    const panIssue = panError(pan);
    if (panIssue) return json(req, res, 400, { error: panIssue });
    const numberIssue = docNumberError(docType, docNumber);
    if (numberIssue) return json(req, res, 400, { error: numberIssue });
    const sellerType = actor.account_type === "business" ? "business" : "individual";
    const companyRegNumber = sellerType === "business" ? sanitizeCompanyReg(body.companyRegNumber || "") : "";
    const vatNumber = sellerType === "business" ? sanitizeVat(body.vatNumber || pan || "") : "";
    if (sellerType === "business") {
      const companyIssue = companyRegError(companyRegNumber);
      if (companyIssue) return json(req, res, 400, { error: companyIssue });
      const vatIssue = vatError(vatNumber);
      if (vatIssue) return json(req, res, 400, { error: vatIssue });
    }
    const prefix = docType === "passport" ? "passport" : docType === "nid" ? "nid" : "citizenship";
    const front = saveKycFile(actor.id, `${prefix}_front`, body.front);
    const back = body.back ? saveKycFile(actor.id, `${prefix}_back`, body.back) : null;
    const address = body.addressProof ? saveKycFile(actor.id, "address", body.addressProof) : null;
    const companyRegFile =
      sellerType === "business" ? saveKycFile(actor.id, "company_reg", body.companyReg) : null;
    const vatCertFile = sellerType === "business" ? saveKycFile(actor.id, "vat_cert", body.vatCert) : null;
    if (!front) return json(req, res, 400, { error: "Upload a clear photo of the front of your ID" });
    if ((docType === "citizenship" || docType === "nid") && !back) {
      return json(req, res, 400, {
        error: docType === "nid" ? "Upload the back of your National ID card" : "Upload the back of your Nepali citizenship card",
      });
    }
    if (sellerType === "business" && !companyRegFile) {
      return json(req, res, 400, { error: "Upload a photo of the company registration certificate" });
    }
    if (sellerType === "business" && !vatCertFile) {
      return json(req, res, 400, { error: "Upload a photo of the VAT certificate" });
    }
    if (sellerType === "business") {
      await (await db()).query(
        `UPDATE users SET account_type = 'business', updated_at = NOW() WHERE id = $1`,
        [actor.id],
      );
    }
    await (await db()).query(
      `INSERT INTO business_profiles (user_id, legal_name, registration_country, tax_id, company_reg_number, vat_number)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE
       SET legal_name = EXCLUDED.legal_name,
           registration_country = COALESCE(EXCLUDED.registration_country, business_profiles.registration_country),
           tax_id = EXCLUDED.tax_id,
           company_reg_number = COALESCE(EXCLUDED.company_reg_number, business_profiles.company_reg_number),
           vat_number = COALESCE(EXCLUDED.vat_number, business_profiles.vat_number),
           updated_at = NOW()`,
      [actor.id, legalName, actor.country || "Nepal", pan, companyRegNumber || null, vatNumber || null],
    );
    if (submittedFullName) {
      const nameParts = submittedFullName.split(/\s+/).filter(Boolean);
      await (await db()).query(
        `UPDATE user_profiles
         SET display_name = $2,
             first_name = $3,
             last_name = $4
         WHERE user_id = $1`,
        [actor.id, submittedFullName, nameParts[0] || null, nameParts.slice(1).join(" ") || null],
      );
    }
    const publicId = randomUUID();
    await (await db()).query(
      `INSERT INTO kyc_documents (public_id, user_id, doc_type, doc_number_encrypted, front_url, back_url, selfie_url, company_reg_url, vat_cert_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')`,
      [publicId, actor.id, docType, encryptDocNumber(docNumber), front, back, address, companyRegFile, vatCertFile],
    );
    return json(req, res, 201, {
      data: { id: publicId, status: "pending", statusLabel: "Pending Review" },
    });
  }

  if (pathname === `${API}/account/feedback` && method === "GET") {
    const score = await feedbackFor(actor.id);
    const received = await (await db()).query(
      `SELECT f.public_id, f.rating, f.comment, f.created_at, f.direction, f.reply,
              f.item_as_described, f.communication, f.shipping_time, f.shipping_cost,
              COALESCE(p.display_name, u.email, u.phone) AS from_name
       FROM feedback f
       JOIN users u ON u.id = f.buyer_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE f.seller_id = $1 AND COALESCE(f.is_hidden, FALSE) = FALSE
       ORDER BY f.created_at DESC`,
      [actor.id],
    );
    const left = await (await db()).query(
      `SELECT f.public_id, f.rating, f.comment, f.created_at, f.direction, f.reply,
              COALESCE(p.display_name, u.email, u.phone) AS to_name
       FROM feedback f
       JOIN users u ON u.id = f.seller_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE f.buyer_id = $1
       ORDER BY f.created_at DESC`,
      [actor.id],
    );
    return json(req, res, 200, {
      score,
      level: actor.seller_level,
      received: received.rows,
      left: left.rows,
    });
  }

  if (pathname === `${API}/account/feedback` && method === "POST") {
    const body = await readJson(req);
    const seller = await findUser(body.sellerId);
    if (!seller || seller.id === actor.id) return json(req, res, 400, { error: "Choose another seller" });
    const rating = ["positive", "neutral", "negative"].includes(body.rating) ? body.rating : null;
    if (!rating) return json(req, res, 400, { error: "Rating must be positive, neutral, or negative" });
    await (await db()).query(
      `INSERT INTO feedback (public_id, seller_id, buyer_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (seller_id, buyer_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
      [randomUUID(), seller.id, actor.id, rating, body.comment ?? null],
    );
    const counts = await (await db()).query(
      `SELECT
         COUNT(*) FILTER (WHERE rating = 'positive') AS positive_count,
         COUNT(*) FILTER (WHERE rating = 'neutral') AS neutral_count,
         COUNT(*) FILTER (WHERE rating = 'negative') AS negative_count
       FROM feedback WHERE seller_id = $1`,
      [seller.id],
    );
    const row = counts.rows[0];
    await (await db()).query(
      `INSERT INTO feedback_scores (user_id, positive_count, neutral_count, negative_count)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
       SET positive_count = EXCLUDED.positive_count,
           neutral_count = EXCLUDED.neutral_count,
           negative_count = EXCLUDED.negative_count`,
      [seller.id, row.positive_count, row.neutral_count, row.negative_count],
    );
    const level = await recomputeLevel(seller.id);
    return json(req, res, 200, { data: { level } });
  }

  if (pathname === `${API}/account/appeals` && method === "GET") {
    const { rows } = await (await db()).query(
      `SELECT a.public_id, a.message, a.status, a.resolution, a.created_at, a.evidence_url, c.action, c.reason
       FROM appeals a
       LEFT JOIN account_actions c ON c.id = a.action_id
       WHERE a.user_id = $1 ORDER BY a.created_at DESC`,
      [actor.id],
    );
    return json(req, res, 200, { data: rows, status: actor.status });
  }

  if (pathname === `${API}/account/appeals` && method === "POST") {
    const body = await readJson(req);
    const message = String(body.message ?? "").trim();
    if (message.length < 8) return json(req, res, 400, { error: "Tell us what you want reviewed" });
    const action = await latestAction(actor.id);
    const canAppeal = isBlockedAccountStatus(actor.status) || action?.action === "warn";
    if (!canAppeal) return json(req, res, 400, { error: "This account is not restricted" });
    const { rows: actions } = await (await db()).query(
      `SELECT id FROM account_actions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [actor.id],
    );
    const evidence = body.evidence ? saveAppealFile(actor.id, body.evidence) : null;
    await (await db()).query(
      `INSERT INTO appeals (public_id, user_id, action_id, message, evidence_url) VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), actor.id, actions[0]?.id ?? null, message, evidence],
    );
    return json(req, res, 201, { data: { status: "pending" } });
  }

  if (pathname === `${API}/admin/status` && method === "GET") {
    const { rows } = await (await db()).query(`SELECT COUNT(*)::int AS count FROM users WHERE is_staff = TRUE`);
    let unreadMessages = 0;
    let pendingKyc = 0;
    let pendingAppeals = 0;
    let pendingPayouts = 0;
    let openDisputes = 0;
    let openTickets = 0;
    let flaggedListings = 0;
    try {
      unreadMessages = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM listing_questions WHERE answer IS NULL`)).rows[0]?.c || 0);
      pendingKyc = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM kyc_documents WHERE status = 'pending'`)).rows[0]?.c || 0);
      pendingAppeals = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM appeals WHERE status = 'pending'`)).rows[0]?.c || 0);
      pendingPayouts = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM payouts WHERE status = 'pending'`)).rows[0]?.c || 0);
      openDisputes = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM cases WHERE status IN ('open','awaiting_seller','awaiting_buyer','escalated')`)).rows[0]?.c || 0);
      openTickets = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM support_tickets WHERE status IN ('open','pending','assigned')`)).rows[0]?.c || 0);
      flaggedListings = Number((await (await db()).query(`SELECT COUNT(*)::int AS c FROM listings WHERE status = 'pending_review' OR moderation_status = 'flagged'`)).rows[0]?.c || 0);
    } catch {
      /* optional tables */
    }
    return json(req, res, 200, {
      staffExists: rows[0].count > 0,
      youAreStaff: isStaffActor(actor),
      staffRole: actor.staff_role || (isStaffActor(actor) ? "support" : "none"),
      unreadMessages,
      pendingKyc,
      pendingAppeals,
      queues: {
        kyc: pendingKyc,
        appeals: pendingAppeals,
        payouts: pendingPayouts,
        disputes: openDisputes,
        tickets: openTickets,
        moderation: flaggedListings,
        messages: unreadMessages,
      },
    });
  }

  if (pathname === `${API}/admin/claim` && method === "POST") {
    // One-time bootstrap only: allowed while NO staff account exists, and only with the
    // deployment's NEXLO_ADMIN_SECRET. Existing staff can never self-promote through this route.
    const limited = rateLimit(req, RateLimitConfig.AUTH_2FA);
    if (limited) return json(req, res, limited.status, limited.body, limited.headers);
    const expected = String(process.env.NEXLO_ADMIN_SECRET || "");
    const provided = String((await readJson(req))?.secret ?? "");
    const a = createHash("sha256").update(provided).digest();
    const b = createHash("sha256").update(expected).digest();
    if (!expected || !timingSafeEqual(a, b)) {
      return json(req, res, 403, { error: "Admin bootstrap is not available" });
    }
    // Atomic: the UPDATE only succeeds if there is still no staff account (no race between two claimants).
    const claimed = await (await db()).query(
      `UPDATE users SET is_staff = TRUE, staff_role = 'super_admin', status = 'active', updated_at = NOW()
       WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM users WHERE is_staff = TRUE)`,
      [actor.id],
    );
    if (!claimed.rowCount) return json(req, res, 403, { error: "Admin bootstrap is not available" });
    return json(req, res, 200, { data: { isStaff: true, staffRole: "super_admin" } });
  }

  if (!pathname.startsWith(`${API}/admin`)) return false;
  if (!actor) return json(req, res, 401, { error: "Sign in required" });
  if (!isStaffActor(actor) && pathname !== `${API}/admin/status` && pathname !== `${API}/admin/claim`) {
    return json(req, res, 403, { error: "Staff only. Sign in at /admin/login with a staff account." });
  }

  if (pathname === `${API}/admin/kyc` && method === "GET") {
    const denied = await denyUnless(actor, "kyc", "read");
    if (denied) return json(req, res, denied.status, denied.body);
    const { rows } = await (await db()).query(
      `SELECT k.public_id, k.doc_type, k.doc_number_encrypted, k.status, k.rejection_reason, k.created_at, k.reviewed_at,
              k.front_url, k.back_url, k.selfie_url, k.company_reg_url, k.vat_cert_url,
              u.email, u.phone, u.username, u.account_type, u.status AS user_status, u.public_id AS user_id, u.is_seller,
              p.display_name, p.first_name, p.last_name, p.country AS profile_country,
              b.legal_name, b.tax_id, b.company_reg_number, b.vat_number, b.registration_country, b.website,
              pay.bank_details,
              addr.line1 AS address_line1, addr.line2 AS address_line2, addr.city AS address_city,
              addr.region AS address_region, addr.postal_code AS address_postal, addr.country AS address_country,
              addr.latitude AS address_latitude, addr.longitude AS address_longitude, addr.geo_accuracy AS address_accuracy,
              listing_loc.item_location AS listing_location, listing_loc.latitude AS listing_latitude,
              listing_loc.longitude AS listing_longitude
       FROM kyc_documents k
       JOIN users u ON u.id = k.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN business_profiles b ON b.user_id = u.id
       LEFT JOIN LATERAL (
         SELECT details AS bank_details
         FROM payout_accounts pa
         WHERE pa.user_id = u.id AND pa.method = 'bank'
         ORDER BY pa.is_default DESC, pa.id DESC
         LIMIT 1
       ) pay ON TRUE
       LEFT JOIN LATERAL (
         SELECT line1, line2, city, region, postal_code, country, latitude, longitude, geo_accuracy
         FROM addresses a
         WHERE a.user_id = u.id
         ORDER BY (a.latitude IS NOT NULL AND a.longitude IS NOT NULL) DESC,
                  a.is_default_shipping DESC, a.created_at DESC
         LIMIT 1
       ) addr ON TRUE
       LEFT JOIN LATERAL (
         SELECT item_location, latitude, longitude
         FROM listings l
         WHERE l.seller_id = u.id
           AND (NULLIF(BTRIM(COALESCE(l.item_location, '')), '') IS NOT NULL OR l.latitude IS NOT NULL)
         ORDER BY (l.latitude IS NOT NULL AND l.longitude IS NOT NULL) DESC, l.updated_at DESC NULLS LAST
         LIMIT 1
       ) listing_loc ON TRUE
       ORDER BY (k.status = 'pending') DESC, k.created_at DESC LIMIT 50`,
    );
    return json(req, res, 200, { data: rows.map(presentAdminKyc) });
  }

  const kycDecision = pathname.match(new RegExp(`^${API}/admin/kyc/([^/]+)$`));
  if (kycDecision && method === "GET") {
    const denied = await denyUnless(actor, "kyc", "read");
    if (denied) return json(req, res, denied.status, denied.body);
    const { rows } = await (await db()).query(
      `SELECT k.public_id, k.doc_type, k.doc_number_encrypted, k.status, k.rejection_reason, k.created_at, k.reviewed_at,
              k.front_url, k.back_url, k.selfie_url, k.company_reg_url, k.vat_cert_url,
              u.email, u.phone, u.username, u.account_type, u.status AS user_status, u.public_id AS user_id, u.is_seller,
              p.display_name, p.first_name, p.last_name, p.country AS profile_country,
              b.legal_name, b.tax_id, b.company_reg_number, b.vat_number, b.registration_country, b.website,
              pay.bank_details,
              addr.line1 AS address_line1, addr.line2 AS address_line2, addr.city AS address_city,
              addr.region AS address_region, addr.postal_code AS address_postal, addr.country AS address_country,
              addr.latitude AS address_latitude, addr.longitude AS address_longitude, addr.geo_accuracy AS address_accuracy,
              listing_loc.item_location AS listing_location, listing_loc.latitude AS listing_latitude,
              listing_loc.longitude AS listing_longitude
       FROM kyc_documents k
       JOIN users u ON u.id = k.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN business_profiles b ON b.user_id = u.id
       LEFT JOIN LATERAL (
         SELECT details AS bank_details
         FROM payout_accounts pa
         WHERE pa.user_id = u.id AND pa.method = 'bank'
         ORDER BY pa.is_default DESC, pa.id DESC
         LIMIT 1
       ) pay ON TRUE
       LEFT JOIN LATERAL (
         SELECT line1, line2, city, region, postal_code, country, latitude, longitude, geo_accuracy
         FROM addresses a
         WHERE a.user_id = u.id
         ORDER BY (a.latitude IS NOT NULL AND a.longitude IS NOT NULL) DESC,
                  a.is_default_shipping DESC, a.created_at DESC
         LIMIT 1
       ) addr ON TRUE
       LEFT JOIN LATERAL (
         SELECT item_location, latitude, longitude
         FROM listings l
         WHERE l.seller_id = u.id
           AND (NULLIF(BTRIM(COALESCE(l.item_location, '')), '') IS NOT NULL OR l.latitude IS NOT NULL)
         ORDER BY (l.latitude IS NOT NULL AND l.longitude IS NOT NULL) DESC, l.updated_at DESC NULLS LAST
         LIMIT 1
       ) listing_loc ON TRUE
       WHERE k.public_id = $1`,
      [kycDecision[1]],
    );
    if (!rows[0]) return json(req, res, 404, { error: "KYC application not found" });
    const data = presentAdminKyc(rows[0]);
    data.address = await withMapPin(data.address);
    return json(req, res, 200, { data });
  }
  if (kycDecision && method === "POST") {
    const denied = await denyUnless(actor, "kyc", "write");
    if (denied) return json(req, res, denied.status, denied.body);
    const body = await readJson(req);
    const decision = body.decision === "approved" ? "approved" : "rejected";
    if (decision === "rejected" && !String(body.reason ?? "").trim()) {
      return json(req, res, 400, { error: "A rejection needs a reason" });
    }
    const { rows } = await (await db()).query(
      `UPDATE kyc_documents
       SET status = $2, rejection_reason = $3, reviewed_by = $4, reviewed_at = NOW()
       WHERE public_id = $1
       RETURNING user_id`,
      [kycDecision[1], decision, decision === "rejected" ? body.reason : null, actor.id],
    );
    if (!rows[0]) return json(req, res, 404, { error: "KYC application not found" });
    if (decision === "approved") {
      const sellerId = rows[0].user_id;
      await enableSeller(sellerId);
      await notify(
        sellerId,
        "kyc_approved",
        "Your account has been verified",
        "Your seller account is verified. You can start listing items on MeroAuction.",
        "/sell/create",
      );
    }
    await audit(actor, "kyc.decide", "kyc", kycDecision[1], { decision, reason: body.reason || null });
    return json(req, res, 200, {
      data: {
        status: decision,
        statusLabel: kycStatusLabel(decision),
        isSeller: decision === "approved",
      },
    });
  }

  if (pathname === `${API}/admin/users` && method === "GET") {
    const denied = await denyUnless(actor, "users", "read");
    if (denied) return json(req, res, denied.status, denied.body);
    const { pageParams, listEnvelope } = await import("./admin-list.mjs");
    const q = `%${String(ctx.searchParams.get("q") ?? "").trim().toLowerCase()}%`;
    const { page, pageSize, offset } = pageParams(ctx.searchParams, 80);
    const where = `WHERE u.deleted_at IS NULL AND (
      $1 = '%%'
      OR lower(u.email) LIKE $1
      OR lower(COALESCE(p.display_name,'')) LIKE $1
      OR lower(COALESCE(u.username,'')) LIKE $1
      OR lower(COALESCE(u.phone,'')) LIKE $1
      OR lower(u.public_id::text) LIKE $1
    )`;
    try {
      const count = await (await db()).query(
        `SELECT COUNT(*)::int AS c FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id ${where}`,
        [q],
      );
      const { rows } = await (await db()).query(
        `SELECT u.public_id, u.email, u.phone, u.username, u.status, u.seller_level, u.is_seller, u.is_staff,
                u.created_at, u.account_type, p.display_name, p.first_name, p.last_name, p.avatar_url, p.country,
                addr.city, addr.region, addr.line1, addr.country AS address_country
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN LATERAL (
           SELECT city, region, line1, country
           FROM addresses a
           WHERE a.user_id = u.id
           ORDER BY a.is_default_shipping DESC, a.created_at
           LIMIT 1
         ) addr ON TRUE
         ${where}
         ORDER BY u.created_at DESC LIMIT $2 OFFSET $3`,
        [q, pageSize, offset],
      );
      const data = rows.map((row) => {
        const location = [row.line1, row.city, row.region, row.address_country || row.country]
          .map((part) => String(part || "").trim())
          .filter((part, index, list) => part && list.indexOf(part) === index)
          .join(", ");
        return {
          ...row,
          location: location || null,
        };
      });
      return json(req, res, 200, listEnvelope(data, { page, pageSize, total: count.rows[0]?.c || 0 }));
    } catch (err) {
      return json(req, res, 500, { error: err instanceof Error ? err.message : "Could not load members" });
    }
  }

  const userPatch = pathname.match(new RegExp(`^${API}/admin/users/([^/]+)$`));
  if (userPatch && method === "PATCH") {
    const denied = await denyUnless(actor, "users", "write");
    if (denied) return json(req, res, denied.status, denied.body);
    const body = await readJson(req);
    const target = await findUser(userPatch[1]);
    if (!target) return json(req, res, 404, { error: "User not found" });
    if (sameAccount(actor, target) && body.staff === false) {
      return json(req, res, 400, { error: "You cannot remove staff access from your own account." });
    }
    if (sameAccount(actor, target) && body.status && isBlockedAccountStatus(body.status)) {
      return json(req, res, 400, { error: "You cannot restrict or blacklist your own account." });
    }
    if (typeof body.staff === "boolean") {
      // New staff default to support until a super_admin assigns a richer role.
      await (await db()).query(
        `UPDATE users
         SET is_staff = $2,
             staff_role = CASE
               WHEN $2 = TRUE AND (staff_role IS NULL OR staff_role = 'none' OR staff_role = '') THEN 'support'
               WHEN $2 = FALSE THEN 'none'
               ELSE staff_role
             END,
             updated_at = NOW()
         WHERE id = $1`,
        [target.id, body.staff],
      );
    }
    if (typeof body.seller === "boolean") {
      await (await db()).query(`UPDATE users SET is_seller = $2, updated_at = NOW() WHERE id = $1`, [target.id, body.seller]);
    }
    if (body.status && ACCOUNT_STATUSES.includes(body.status)) {
      await (await db()).query(`UPDATE users SET status = $2, updated_at = NOW() WHERE id = $1`, [target.id, body.status]);
    }
    await audit(actor, "user.patch", "user", target.public_id, body);
    return json(req, res, 200, { data: { id: target.public_id } });
  }

  if (pathname === `${API}/admin/actions` && method === "POST") {
    const denied = await denyUnless(actor, "users", "write");
    if (denied) return json(req, res, denied.status, denied.body);
    const body = await readJson(req);
    const action = ["warn", "restrict", "suspend", "restore", "inactive", "under_review", "blacklist"].includes(body.action)
      ? body.action
      : null;
    const reason = String(body.reason ?? "").trim();
    if (!action || reason.length < 3) return json(req, res, 400, { error: "Choose an action and a reason" });
    const target = await findUser(body.userId);
    if (!target) return json(req, res, 404, { error: "User not found" });
    const blockedSelf = standingActionError(action, actor, target);
    if (blockedSelf) return json(req, res, 400, { error: blockedSelf });
    const status = statusForAction(action);
    await (await db()).query(`UPDATE users SET status = $2, updated_at = NOW() WHERE id = $1`, [target.id, status]);
    await (await db()).query(
      `INSERT INTO account_actions (public_id, user_id, action, reason, until_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), target.id, action, reason, body.until || null, actor.id],
    );
    await audit(actor, "user.action", "user", target.public_id, { action, reason, status });
    return json(req, res, 200, { data: { status, kind: standingKind(action) || "Restored" } });
  }

  if (pathname === `${API}/admin/appeals` && method === "GET") {
    const denied = await denyUnless(actor, "appeals", "read");
    if (denied) return json(req, res, denied.status, denied.body);
    const { rows } = await (await db()).query(
      `SELECT a.public_id, a.message, a.status, a.evidence_url, a.created_at,
              u.email, u.public_id AS user_id, p.display_name,
              c.action, c.reason, c.until_at
       FROM appeals a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN account_actions c ON c.id = a.action_id
       WHERE a.status = 'pending'
       ORDER BY a.created_at`,
    );
    return json(req, res, 200, {
      data: rows.map((row) => ({
        ...row,
        evidence: row.evidence_url ? `/api/v1/admin/appeals/${row.public_id}/file` : null,
        evidence_url: undefined,
        kind: standingKind(row.action),
      })),
    });
  }

  const appealFile = pathname.match(new RegExp(`^${API}/admin/appeals/([^/]+)/file$`));
  if (appealFile && method === "GET") {
    const { rows } = await (await db()).query(
      `SELECT user_id, evidence_url FROM appeals WHERE public_id = $1`,
      [appealFile[1]],
    );
    const doc = rows[0];
    if (!doc?.evidence_url) return json(req, res, 404, { error: "No evidence file" });
    const path = join(appealsDir, String(doc.user_id), doc.evidence_url);
    if (!existsSync(path)) return json(req, res, 404, { error: "No evidence file" });
    const bytes = readFileSync(path);
    const type = doc.evidence_url.endsWith(".png") ? "image/png" : doc.evidence_url.endsWith(".pdf") ? "application/pdf" : "image/jpeg";
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": bytes.length,
      "Cache-Control": process.env.ENABLE_BROWSER_CACHE === "1" ? "private, max-age=60" : "no-store",
    });
    res.end(bytes);
    return true;
  }

  const appealDecision = pathname.match(new RegExp(`^${API}/admin/appeals/([^/]+)$`));
  if (appealDecision && method === "POST") {
    const denied = await denyUnless(actor, "appeals", "write");
    if (denied) return json(req, res, denied.status, denied.body);
    const body = await readJson(req);
    const lift = body.decision === "overturned" || body.decision === "lift";
    const decision = lift ? "overturned" : "upheld";
    const resolution = String(body.resolution || "").trim();
    if (resolution.length < 3) {
      return json(req, res, 400, { error: "A decision note (min 3 characters) is required" });
    }
    const { rows } = await (await db()).query(`SELECT user_id FROM appeals WHERE public_id = $1`, [appealDecision[1]]);
    if (!rows[0]) return json(req, res, 404, { error: "Appeal not found" });
    await (await db()).query(
      `UPDATE appeals SET status = $2, resolution = $3, reviewed_by = $4, reviewed_at = NOW() WHERE public_id = $1`,
      [appealDecision[1], decision, resolution, actor.id],
    );
    if (decision === "overturned") {
      await (await db()).query(`UPDATE users SET status = 'active', updated_at = NOW() WHERE id = $1`, [rows[0].user_id]);
      await (await db()).query(
        `INSERT INTO account_actions (public_id, user_id, action, reason, created_by)
         VALUES ($1, $2, 'restore', $3, $4)`,
        [randomUUID(), rows[0].user_id, resolution, actor.id],
      );
    }
    await audit(actor, "appeal.decide", "appeal", appealDecision[1], { decision, resolution });
    return json(req, res, 200, { data: { status: decision } });
  }

  if (await handleStaffExtras(req, res, ctx, actor)) return true;

  return false;
}

export function readKycFile(userId, file) {
  const path = join(kycDir, String(userId), file);
  if (!existsSync(path)) return null;
  return readFileSync(path);
}
