/**
 * GetPay (NCHL) web checkout. Browser SDK + server-side merchant-status check.
 * Docs: https://getpay.global/web-integration/
 *
 * Return token is base64 JSON { id, oprSecret }.
 * oprSecret = base64(SHA-256(oprKey + transactionId)) of the raw digest.
 * The token is not proof of payment; merchant-status is.
 */
import { createHash, timingSafeEqual } from "node:crypto";

/** SDK compares websiteDomain to window.location.origin (never a trailing slash). */
const SDK_WEBSITE_DOMAIN = "https://meroauction.com";
/** NCHL UAT validate-merchant accepts this exact URL (no trailing slash). */
const REGISTERED_MERCHANT_URL = "https://meroauction.com";

/** NMB / NCHL GetPay UAT checkout. The NCHL minio v5 bundle sends cardInformationJwt with 3DS setup. */
const TEST_BUNDLE = "https://minio-getpay.nchl.com.np/getpay-cdn/webcheckout/v5/bundle.js";
const LEGACY_FINPOS_BUNDLE = "https://minio.finpos.global/getpay-cdn/webcheckout/v5/bundle.js";
const UAT_BASE = "https://uat-bank-getpay.nchl.com.np/ecom-web-checkout/v1/secure-merchant/transactions";
/** Public NCHL UAT operator keys (same as GetPay docs / bank test pack). Not for PAYMENTS_LIVE=1. */
const UAT_PAP_INFO = "eyJpbnN0aXR1dGlvbklkIjoiMTI4IiwibWlkIjoiMTAwMDAwMDAxMjM0NTY0IiwidGlkIjoiMTIzMTMxMjMifQ==";
const UAT_OPR_KEY = "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5";

function sandboxFallbackAllowed(env = process.env) {
  return env.PAYMENTS_LIVE !== "1";
}

export function getpayWebsiteDomain(_env = process.env) {
  return SDK_WEBSITE_DOMAIN;
}

export function getpayMerchantUrl(_env = process.env) {
  return REGISTERED_MERCHANT_URL;
}

export function getpayConfigured(env = process.env) {
  const cfg = getpayConfig(env);
  return Boolean(cfg.papInfo && cfg.oprKey);
}

export function getpayConfig(env = process.env, headers = {}) {
  const useUat = sandboxFallbackAllowed(env);
  const papInfo = String((useUat ? UAT_PAP_INFO : env.GETPAY_PAP_INFO) || "").trim();
  const oprKey = String((useUat ? UAT_OPR_KEY : env.GETPAY_OPR_KEY) || "").trim();
  const insKey = env.GETPAY_INS_KEY == null ? "" : String(env.GETPAY_INS_KEY);
  const fromEnv = String(env.GETPAY_BUNDLE_URL || "").trim();
  const bundleUrl = useUat || !fromEnv || /finpos\.global/i.test(fromEnv) ? TEST_BUNDLE : fromEnv;
  const fromBase = String(env.GETPAY_BASE_URL || "").trim();
  const baseUrl = (useUat || !fromBase || /finpos\.global/i.test(fromBase) ? UAT_BASE : fromBase).replace(/\/$/, "");
  const websiteDomain = getpayWebsiteDomain(env);
  const siteOrigin = websiteDomain.replace(/\/$/, "");
  return {
    papInfo,
    oprKey,
    insKey,
    bundleUrl,
    baseUrl,
    websiteDomain,
    merchantUrl: getpayMerchantUrl(env),
    siteOrigin,
    businessName: env.GETPAY_BUSINESS_NAME || "MeroAuction",
    imageUrl: env.GETPAY_IMAGE_URL == null ? `${siteOrigin}/meroauction-logo.png` : String(env.GETPAY_IMAGE_URL).trim(),
    currency: env.GETPAY_CURRENCY || "NPR",
    themeColor: env.GETPAY_THEME_COLOR || "#3665f3",
  };
}

export function getpayOprSecret(oprKey, transactionId) {
  return createHash("sha256")
    .update(String(oprKey) + String(transactionId), "utf8")
    .digest("base64");
}

export function sameSecret(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export function decodeGetpayToken(raw) {
  const token = String(raw || "").trim().replace(/ /g, "+");
  if (!token) return null;
  if (/^[a-f0-9-]{16,}$/i.test(token)) {
    return { id: token, oprSecret: "" };
  }
  let text = "";
  try {
    text = Buffer.from(token, "base64").toString("utf8");
  } catch {
    return null;
  }
  try {
    const json = JSON.parse(text);
    if (json && typeof json.id === "string" && json.id) {
      return {
        id: json.id,
        oprSecret: typeof json.oprSecret === "string" ? json.oprSecret : "",
      };
    }
  } catch {
    /* some implementations send id:oprSecret */
  }
  const i = text.indexOf(":");
  if (i > 0 && i < text.length - 1) {
    return { id: text.slice(0, i), oprSecret: text.slice(i + 1) };
  }
  return null;
}

export function getpayClientRequestId(paymentId) {
  return `mero-${paymentId}`;
}

export function getpayCountry(raw = "") {
  const value = String(raw || "").trim();
  if (!value || /^(nepal|np|npl)$/i.test(value)) return "Nepal";
  return value;
}

export function getpayUserInfo(order = {}, email = "") {
  const line = [order.shipping_address_line1, order.shipping_address_line2].filter(Boolean).join(", ");
  return {
    name: String(order.shipping_name || "Customer").trim() || "Customer",
    email: String(email || order.buyer_email || "buyer@meroauction.com").trim(),
    state: String(order.shipping_state || "Bagmati").trim() || "Bagmati",
    country: getpayCountry(order.shipping_country),
    zipcode: String(order.shipping_postal_code || "44600").trim() || "44600",
    city: String(order.shipping_city || "Kathmandu").trim() || "Kathmandu",
    address: line || "Kathmandu",
  };
}

export function sdkOptions({ amount, clientRequestId, headers = {}, orderHtml = "", userInfo }) {
  const cfg = getpayConfig(process.env, headers);
  const origin = cfg.siteOrigin;
  const info = userInfo && userInfo.name ? userInfo : getpayUserInfo({}, "");
  return {
    papInfo: cfg.papInfo,
    oprKey: cfg.oprKey,
    ...(String(cfg.insKey || "").trim() ? { insKey: String(cfg.insKey).trim() } : {}),
    clientRequestId,
    price: Number(Number(amount).toFixed(2)),
    currency: cfg.currency,
    websiteDomain: cfg.websiteDomain,
    registeredMerchantUrl: cfg.merchantUrl,
    businessName: cfg.businessName,
    imageUrl: cfg.imageUrl,
    themeColor: cfg.themeColor,
    allowBillingAddressFields: true,
    userInfo: info,
    prefill: {
      name: true,
      email: true,
      state: true,
      city: true,
      address: true,
      zipcode: true,
      country: true,
    },
    disableFields: {
      name: false,
      email: false,
      state: false,
      city: false,
      address: false,
      zipcode: false,
      country: false,
    },
    baseUrl: cfg.baseUrl,
    callbackUrl: {
      successUrl: `${origin}/payment/getpay/success`,
      failUrl: `${origin}/payment/getpay/fail`,
    },
    orderInformationUI: orderHtml || `<div style="font-family:Arial,sans-serif"><h3>MeroAuction</h3><p>NPR ${Number(amount).toFixed(2)}</p></div>`,
  };
}

export async function getpayMerchantStatus(transactionId, env = process.env) {
  const cfg = getpayConfig(env);
  const res = await fetch(`${cfg.baseUrl}/merchant-status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: String(transactionId) }),
  });
  const raw = await res.text();
  let json = {};
  try {
    json = JSON.parse(raw);
  } catch {
    json = { message: raw };
  }
  return { ok: res.ok, statusCode: res.status, json, raw };
}

export function getpayPaidStatus(dataStatus) {
  return /^(SUCCESS|APPROVED)$/i.test(String(dataStatus || ""));
}

export function getpayFailedStatus(dataStatus) {
  return /^(FAILED|FAILURE|DECLINED|CANCELLED|CANCELED)$/i.test(String(dataStatus || ""));
}
