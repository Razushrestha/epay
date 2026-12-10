export const AUTH_COOKIE = "ma_auth";
export const SID_COOKIE = "ma_sid";
export const CONSENT_COOKIE = "ma_consent";

export function readCookie(name: string) {
  if (typeof document === "undefined") return "";
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const row = part.trim();
    if (row.startsWith(prefix)) {
      try {
        return decodeURIComponent(row.slice(prefix.length));
      } catch {
        return row.slice(prefix.length);
      }
    }
  }
  return "";
}

export function writeCookie(name: string, value: string, days: number) {
  if (typeof document === "undefined") return;
  const maxAge = Math.max(0, Math.floor(days * 86400));
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function clearCookie(name: string) {
  writeCookie(name, "", 0);
}
