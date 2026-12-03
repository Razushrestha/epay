/**
 * GetPay (NCHL) web checkout. Browser SDK + server-side merchant-status check.
 * Docs: https://getpay.global/web-integration/
 *
 * Return token is base64 JSON { id, oprSecret }.
 * oprSecret = base64(SHA-256(oprKey + transactionId)) of the raw digest.
 * The token is not proof of payment; merchant-status is.
 */
import { createHash, timingSafeEqual } from "node:crypto";

/** NCHL UAT merchant 100000001234564 is registered as this exact origin (trailing slash required). */
const REGISTERED_WEBSITE_DOMAIN = "https://meroauction.com/";

const UAT_BUNDLE = "https://minio.finpos.global/getpay-cdn/webcheckout/v5/bundle.js";
const UAT_BASE = "https://uat-bank-getpay.nchl.com.np/ecom-web-checkout/v1/secure-merchant/transactions";
/** Public NCHL UAT operator keys (same as GetPay docs / bank test pack). Not for PAYMENTS_LIVE=1. */
const UAT_PAP_INFO = "eyJpbnN0aXR1dGlvbklkIjoiMTI4IiwibWlkIjoiMTAwMDAwMDAxMjM0NTY0IiwidGlkIjoiMTIzMTMxMjMifQ==";
const UAT_OPR_KEY = "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5";

function sandboxFallbackAllowed(env = process.env) {
  return env.PAYMENTS_LIVE !== "1";
}

export function getpayWebsiteDomain(env = process.env) {
  const raw = String(env.GETPAY_WEBSITE_DOMAIN || REGISTERED_WEBSITE_DOMAIN).trim() || REGISTERED_WEBSITE_DOMAIN;
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (url.hostname === "meroauction.com" || url.hostname === "www.meroauction.com") {
      return REGISTERED_WEBSITE_DOMAIN;
    }
  } catch {
    return REGISTERED_WEBSITE_DOMAIN;
  }
  return raw;
}

export function getpayConfigured(env = process.env) {
  const cfg = getpayConfig(env);
  return Boolean(cfg.papInfo && cfg.oprKey);
}

export function getpayConfig(env = process.env, headers = {}) {
  const useUat = sandboxFallbackAllowed(env);
  const papInfo = String(env.GETPAY_PAP_INFO || (useUat ? UAT_PAP_INFO : "")).trim();
  const oprKey = String(env.GETPAY_OPR_KEY || (useUat ? UAT_OPR_KEY : "")).trim();
  const insKey = env.GETPAY_INS_KEY == null ? "" : String(env.GETPAY_INS_KEY);
  const bundleUrl = String(env.GETPAY_BUNDLE_URL || UAT_BUNDLE).trim();
  const baseUrl = String(env.GETPAY_BASE_URL || UAT_BASE).replace(/\/$/, "");
  const websiteDomain = getpayWebsiteDomain(env);
  const siteOrigin = websiteDomain.replace(/\/$/, "");
  return {
    papInfo,
    oprKey,
    insKey,
    bundleUrl,
    baseUrl,
    websiteDomain,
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
  let text = "";
  try {
    text = Buffer.from(token, "base64").toString("utf8");
  } catch {
    return null;
  }
  try {
    const json = JSON.parse(text);
    if (json && typeof json.id === "string" && json.id && typeof json.oprSecret === "string" && json.oprSecret) {
      return { id: json.id, oprSecret: json.oprSecret };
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
  if (!value || /^(nepal|np|npl)$/i.test(value)) return "NPL";
  if (value.length === 2 || value.length === 3) return value.toUpperCase();
  return "NPL";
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
    insKey: cfg.insKey,
    clientRequestId,
    price: Number(amount),
    currency: cfg.currency,
    websiteDomain: cfg.websiteDomain,
    registeredMerchantUrl: cfg.websiteDomain,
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
    body: JSON.stringify({ id: String(transactionId), papInfo: cfg.papInfo }),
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
