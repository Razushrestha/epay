import assert from "node:assert/strict";
import test from "node:test";
import { paymentsLiveProblems, productionConfigProblems } from "./security/config-check.mjs";

process.env.DATABASE_URL ||= "postgres://user:pass@localhost:5432/unused";
const { parseGatewayAmount, sameAmount, webhookSignatureValid } = await import("./payments.mjs");

test("gateway amounts parse commas and reject junk", () => {
  assert.equal(parseGatewayAmount("1,921.0"), 1921);
  assert.equal(parseGatewayAmount("100"), 100);
  assert.ok(Number.isNaN(parseGatewayAmount("abc")));
  assert.equal(parseGatewayAmount(undefined), 0);
});

test("a 1 NPR GetPay amount cannot satisfy a 1921 NPR order", () => {
  assert.equal(sameAmount(1921, 1), false);
  assert.equal(sameAmount(1921, parseGatewayAmount("1,921.0")), true);
  assert.equal(sameAmount(1921, 0), false);
});

test("webhook signature check rejects a wrong or missing signature", () => {
  const prev = process.env.GETPAY_WEBHOOK_SECRET;
  process.env.GETPAY_WEBHOOK_SECRET = "unit-test-webhook-secret";
  const payload = { id: "abc", status: "SUCCESS" };
  assert.equal(webhookSignatureValid("getpay", payload, {}).ok, false);
  assert.equal(webhookSignatureValid("getpay", payload, { "x-getpay-signature": "deadbeef" }).ok, false);
  if (prev === undefined) delete process.env.GETPAY_WEBHOOK_SECRET;
  else process.env.GETPAY_WEBHOOK_SECRET = prev;
});

test("PAYMENTS_LIVE=1 refuses public GetPay UAT settings", () => {
  assert.deepEqual(paymentsLiveProblems({}), []);
  const sandbox = paymentsLiveProblems({
    PAYMENTS_LIVE: "1",
    GETPAY_OPR_KEY: "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5",
    GETPAY_BASE_URL: "https://uat-bank-getpay.nchl.com.np/ecom-web-checkout/v1/secure-merchant/transactions",
  });
  assert.ok(sandbox.length >= 2);
  const live = {
    PAYMENTS_LIVE: "1",
    GETPAY_OPR_KEY: "live-opr-key-not-uat",
    GETPAY_PAP_INFO: "live-pap-info",
    GETPAY_BASE_URL: "https://ecom-getpay.nchl.com.np/ecom-web-checkout/v1/secure-merchant/transactions",
  };
  assert.deepEqual(paymentsLiveProblems(live), []);
  const strong = "a".repeat(40);
  assert.ok(
    productionConfigProblems({ JWT_SECRET: strong, CORS_ORIGIN: "https://s.example", PAYMENTS_LIVE: "1" }).length > 0,
  );
});
