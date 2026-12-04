import assert from "node:assert/strict";
import test from "node:test";
import { decodeGetpayToken, getpayClientRequestId, getpayOprSecret, getpayUserInfo, sameSecret, sdkOptions } from "./getpay.mjs";

test("oprSecret matches the published NCHL test vector", () => {
  const oprKey = "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5";
  const id = "0cc5b1a39f3c4cad864bc1c6a524534f";
  assert.equal(getpayOprSecret(oprKey, id), "FsNmsEdMIM6tH60Wmq7oxfd0kjoK2pxloT35YvHwjOM=");
});

test("decodeGetpayToken accepts JSON and id:oprSecret forms, and restores + from spaces", () => {
  const payload = Buffer.from(JSON.stringify({ id: "abc", oprSecret: "x+y" })).toString("base64");
  const spaced = payload.replace(/\+/g, " ");
  assert.deepEqual(decodeGetpayToken(spaced), { id: "abc", oprSecret: "x+y" });
  const colon = Buffer.from("txn:secretValue").toString("base64");
  assert.deepEqual(decodeGetpayToken(colon), { id: "txn", oprSecret: "secretValue" });
  const idOnly = Buffer.from(JSON.stringify({ id: "txn-only" })).toString("base64");
  assert.deepEqual(decodeGetpayToken(idOnly), { id: "txn-only", oprSecret: "" });
  assert.equal(decodeGetpayToken(""), null);
  assert.equal(decodeGetpayToken("%%%"), null);
});

test("merchant-status posts only the tokenInfo id", async () => {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: String(init?.body || "") });
    return { ok: true, status: 200, text: async () => "{}" };
  };
  try {
    const { getpayMerchantStatus } = await import("./getpay.mjs");
    await getpayMerchantStatus("token-info-id", { PAYMENTS_LIVE: "0" });
    assert.match(calls[0].url, /\/merchant-status$/);
    assert.deepEqual(JSON.parse(calls[0].body), { id: "token-info-id" });
  } finally {
    globalThis.fetch = orig;
  }
});

test("sameSecret is length-safe", () => {
  assert.equal(sameSecret("aa", "aa"), true);
  assert.equal(sameSecret("aa", "bb"), false);
  assert.equal(sameSecret("aa", "a"), false);
});

test("clientRequestId is never empty", () => {
  assert.equal(getpayClientRequestId(41), "mero-41");
});

test("GetPay options always include a complete userInfo object", () => {
  const info = getpayUserInfo(
    {
      shipping_name: "Raju shrestha",
      shipping_address_line1: "kupondole",
      shipping_city: "kathmandu",
      shipping_state: "Bagmati",
      shipping_postal_code: "44600",
    },
    "raju@example.com",
  );
  for (const key of ["name", "email", "state", "country", "zipcode", "city", "address"]) {
    assert.equal(typeof info[key], "string");
    assert.ok(info[key].length > 0);
  }
  const options = sdkOptions({ amount: 100, clientRequestId: "mero-1", userInfo: info });
  assert.equal(options.userInfo.email, "raju@example.com");
  assert.equal(options.userInfo.country, "Nepal");
  assert.equal(options.userInfo.city, "kathmandu");
  assert.equal(options.userInfo.address, "kupondole");
  assert.match(options.imageUrl, /meroauction-logo\.png$/);
  assert.equal(options.businessName, "MeroAuction");
  assert.equal(options.allowBillingAddressFields, true);
  assert.equal(options.websiteDomain, "https://meroauction.com");
  assert.equal(options.registeredMerchantUrl, "https://meroauction.com/");
  assert.equal(options.callbackUrl.successUrl, "https://meroauction.com/payment/getpay/success");
});

test("UAT checkout uses the NCHL minio v5 bundle that sends cardInformationJwt", async () => {
  const { getpayConfig } = await import("./getpay.mjs");
  const nchl = "https://minio-getpay.nchl.com.np/getpay-cdn/webcheckout/v5/bundle.js";
  const nchlBase = "https://uat-bank-getpay.nchl.com.np/ecom-web-checkout/v1/secure-merchant/transactions";
  assert.equal(getpayConfig({ PAYMENTS_LIVE: "0" }).bundleUrl, nchl);
  assert.equal(getpayConfig({ PAYMENTS_LIVE: "0" }).baseUrl, nchlBase);
  assert.equal(
    getpayConfig({
      PAYMENTS_LIVE: "0",
      GETPAY_BUNDLE_URL: "https://minio.finpos.global/getpay-cdn/webcheckout/v5/bundle.js",
      GETPAY_BASE_URL: "https://getpay-staging.finpos.global/ecom-gateway/v1/secure-merchant/transactions",
    }).bundleUrl,
    nchl,
  );
  assert.equal(
    getpayConfig({
      PAYMENTS_LIVE: "0",
      GETPAY_BASE_URL: "https://getpay-staging.finpos.global/ecom-gateway/v1/secure-merchant/transactions",
    }).baseUrl,
    nchlBase,
  );
  const uatCfg = getpayConfig({
    PAYMENTS_LIVE: "0",
    GETPAY_PAP_INFO: "eyJtaWQiOiJmaW5wb3MtbGl2ZS1taWQifQ==",
    GETPAY_OPR_KEY: "finpos-live-opr-key",
  });
  assert.equal(uatCfg.papInfo, "eyJpbnN0aXR1dGlvbklkIjoiMTI4IiwibWlkIjoiMTAwMDAwMDAxMjM0NTY0IiwidGlkIjoiMTIzMTMxMjMifQ==");
  assert.equal(uatCfg.oprKey, "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5");
});

test("GetPay website domain is apex even if www is configured", async () => {
  const { getpayWebsiteDomain, getpayMerchantUrl } = await import("./getpay.mjs");
  assert.equal(getpayWebsiteDomain({ GETPAY_WEBSITE_DOMAIN: "https://www.meroauction.com/" }), "https://meroauction.com");
  assert.equal(getpayWebsiteDomain({ GETPAY_WEBSITE_DOMAIN: "www.meroauction.com" }), "https://meroauction.com");
  assert.equal(getpayWebsiteDomain({ GETPAY_WEBSITE_DOMAIN: "https://localhost:3000/" }), "https://meroauction.com");
  assert.equal(getpayMerchantUrl(), "https://meroauction.com/");
});

test("UAT PAP INFO decodes to NCHL test MID/TID", () => {
  const pap = "eyJpbnN0aXR1dGlvbklkIjoiMTI4IiwibWlkIjoiMTAwMDAwMDAxMjM0NTY0IiwidGlkIjoiMTIzMTMxMjMifQ==";
  const decoded = JSON.parse(Buffer.from(pap, "base64").toString("utf8"));
  assert.deepEqual(decoded, { institutionId: "128", mid: "100000001234564", tid: "12313123" });
});
