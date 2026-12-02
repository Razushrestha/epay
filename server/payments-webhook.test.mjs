import "./test-db-guard.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

process.env.GETPAY_WEBHOOK_SECRET = "unit-test-webhook-secret";

const { handleWebhook } = await import("./payments.mjs");
const { query, initDb } = await import("./db.mjs");

function sign(payload) {
  return createHmac("sha256", process.env.GETPAY_WEBHOOK_SECRET).update(JSON.stringify(payload)).digest("hex");
}

test("signed GetPay webhook is stored and replay is ignored", async () => {
  await initDb();
  const payload = {
    event_type: "payment",
    id: `WH-${Date.now()}`,
    status: "SUCCESS",
  };
  const headers = { "x-getpay-signature": sign(payload) };

  const first = await handleWebhook("getpay", payload, headers);
  assert.equal(first.status, 200);
  assert.equal(first.body.replayed, false);

  const second = await handleWebhook("getpay", payload, headers);
  assert.equal(second.status, 200);
  assert.equal(second.body.replayed, true);

  const unsigned = await handleWebhook("getpay", payload, {});
  assert.equal(unsigned.status, 401);
});
