import "./test-db-guard.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { getpayOprSecret } from "./getpay.mjs";

const oprKey = "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5";
process.env.GETPAY_OPR_KEY = oprKey;
process.env.GETPAY_PAP_INFO ||= "eyJpbnN0aXR1dGlvbklkIjoiMTI4IiwibWlkIjoiMTAwMDAwMDAxMjM0NTY0IiwidGlkIjoiMTIzMTMxMjMifQ==";

let merchant = { status: "SUCCESS", amount: 5000, clientId: "missing" };

globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify({ status: 0, message: "SUCCESS", data: merchant }),
});

const { confirmGetpayToken } = await import("./payments.mjs");
const { query, initDb } = await import("./db.mjs");

function tokenFor(id) {
  return Buffer.from(JSON.stringify({ id, oprSecret: getpayOprSecret(oprKey, id) })).toString("base64");
}

let counter = 0;
const runId = Date.now();
async function seed(amount) {
  counter += 1;
  const orderNumber = `ORD-G${String(runId).slice(-7)}${counter}`.slice(0, 20);
  const order = await query(
    `INSERT INTO orders (buyer_id, order_number, status, subtotal, shipping_amount, tax_amount, total_amount, shipping_name, shipping_phone, donation_amount)
     VALUES (145, $1, 'pending_payment', $2, 0, 0, $3, 'GetPay Test', '9800000000', 0)
     RETURNING id`,
    [orderNumber, amount, amount],
  );
  const payment = await query(
    `INSERT INTO payments (order_id, gateway, amount, status, gateway_response)
     VALUES ($1, 'getpay', $2, 'pending', $3) RETURNING id`,
    [order.rows[0].id, amount, JSON.stringify({ clientRequestId: `mero-pending` })],
  );
  const paymentId = payment.rows[0].id;
  const clientRequestId = `mero-${paymentId}`;
  await query(`UPDATE payments SET gateway_response = $2::jsonb WHERE id = $1`, [
    paymentId,
    JSON.stringify({ clientRequestId }),
  ]);
  return { orderNumber, paymentId, clientRequestId };
}

const orderStatus = async (orderNumber) =>
  (await query(`SELECT status FROM orders WHERE order_number = $1`, [orderNumber])).rows[0].status;

test("GetPay: a SUCCESS for the wrong clientId cannot mark anything paid", async () => {
  await initDb();
  const victim = await seed(5000);
  merchant = { status: "SUCCESS", amount: 5000, clientId: "someone-else" };
  const result = await confirmGetpayToken(tokenFor(`txn-${runId}-a`));
  assert.equal(result.verified, false);
  assert.equal(await orderStatus(victim.orderNumber), "pending_payment");
});

test("GetPay: SUCCESS for the wrong amount is rejected", async () => {
  await initDb();
  const order = await seed(5000);
  merchant = { status: "SUCCESS", amount: 1, clientId: order.clientRequestId };
  const result = await confirmGetpayToken(tokenFor(`txn-${runId}-b`));
  assert.equal(result.verified, false);
  assert.equal(await orderStatus(order.orderNumber), "pending_payment");
});

test("GetPay: a cheap SUCCESS cannot settle an expensive order", async () => {
  await initDb();
  const cheap = await seed(100);
  const expensive = await seed(90000);
  merchant = { status: "SUCCESS", amount: 100, clientId: cheap.clientRequestId };
  await confirmGetpayToken(tokenFor(`txn-${runId}-c`));
  assert.equal(await orderStatus(cheap.orderNumber), "paid");
  assert.equal(await orderStatus(expensive.orderNumber), "pending_payment");
});

test("GetPay: the matching SUCCESS still completes", async () => {
  await initDb();
  const order = await seed(1921);
  merchant = { status: "SUCCESS", amount: 1921, clientId: order.clientRequestId };
  const result = await confirmGetpayToken(tokenFor(`txn-${runId}-d`));
  assert.equal(result.verified, true);
  assert.equal(await orderStatus(order.orderNumber), "paid");
});
