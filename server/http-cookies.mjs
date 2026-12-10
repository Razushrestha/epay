/** Cookie names and helpers for auth, guest cart, and consent. */

export const AUTH_COOKIE = "ma_auth";
export const SID_COOKIE = "ma_sid";
export const CONSENT_COOKIE = "ma_consent";

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const cut = part.indexOf("=");
    if (cut < 1) continue;
    const key = part.slice(0, cut).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(cut + 1).trim());
    } catch {
      out[key] = part.slice(cut + 1).trim();
    }
  }
  return out;
}

function cookieSuffix({ maxAge, httpOnly }) {
  const bits = ["Path=/", "SameSite=Lax"];
  if (httpOnly) bits.push("HttpOnly");
  if (process.env.NODE_ENV === "production") bits.push("Secure");
  if (maxAge != null) bits.push(`Max-Age=${Math.max(0, Math.floor(Number(maxAge) || 0))}`);
  return bits.join("; ");
}

export function authSetCookie(token, { remember } = {}) {
  const days = remember === false ? 1 : 30;
  return `${AUTH_COOKIE}=${encodeURIComponent(token)}; ${cookieSuffix({ maxAge: days * 86400, httpOnly: true })}`;
}

export function authClearCookie() {
  return `${AUTH_COOKIE}=; ${cookieSuffix({ maxAge: 0, httpOnly: true })}`;
}

export function tokenFromHeaders(headers = {}) {
  const raw = String(headers.authorization ?? headers.Authorization ?? "");
  if (/^Bearer\s+\S/i.test(raw)) return raw.replace(/^Bearer\s+/i, "").trim();
  return parseCookies(headers.cookie ?? headers.Cookie)[AUTH_COOKIE] || "";
}

export function sessionIdFromHeaders(headers = {}) {
  const headerId = String(headers["x-session-id"] ?? headers["X-Session-Id"] ?? "").trim();
  if (headerId) return headerId;
  return parseCookies(headers.cookie ?? headers.Cookie)[SID_COOKIE] || "";
}

export function authCookieHeader(token, remember) {
  return { "Set-Cookie": authSetCookie(token, { remember }) };
}
