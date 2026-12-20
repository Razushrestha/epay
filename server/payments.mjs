/**
 * NMB Bank checkout via NCHL GetPay (operator-hosted web checkout).
 */
import { query } from "./db.mjs";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { onOrderPaid } from "./ledger.mjs";
import { publicFrontend } from "./public-urls.mjs";
import { ensureCheckoutSessionTables } from "./cart.mjs";
import { tokenFromHeaders } from "./http-cookies.mjs";
import {
  decodeGetpayToken,
  getpayClientRequestId,
  getpayConfigured,
  getpayConfig,
  getpayFailedStatus,
  getpayMerchantStatus,
  getpayOprSecret,
  getpayPaidStatus,
  sameSecret,
  getpayUserInfo,
  sdkOptions,
} from "./getpay.mjs";

export function parseGatewayAmount(value) {
  const n = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : NaN;
}

export function sameAmount(a, b) {
  return Math.abs(Number(a) - Number(b)) < 0.01;
}

async function transactionUsedElsewhere(gateway, transactionId, paymentId) {
  if (!transactionId) return false;
  const used = await query(
    `SELECT 1 FROM payments
     WHERE gateway = $1 AND gateway_transaction_id = $2 AND id <> $3 AND status = 'completed' LIMIT 1`,
    [gateway, String(transactionId), paymentId],
  );
  return Boolean(used.rows[0]);
}

async function deductPaidStock(orderId) {
  const items = await query(
    `SELECT listing_id, variation_sku_id, quantity FROM order_items WHERE order_id = $1`,
    [orderId],
  );
  for (const item of items.rows) {
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;
    if (item.variation_sku_id) {
      await query(`UPDATE listing_variation_skus SET quantity = GREATEST(0, quantity - $1) WHERE id = $2`, [
        qty,
        item.variation_sku_id,
      ]);
    } else {
      await query(`UPDATE listings SET quantity = GREATEST(0, quantity - $1) WHERE id = $2`, [qty, item.listing_id]);
    }
  }
}

async function markOrderPaid(orderNumber, notes) {
  const found = await query(`SELECT id, buyer_id, checkout_session_id FROM orders WHERE order_number = $1`, [orderNumber]);
  if (!found.rows[0]) return null;
  const orderId = found.rows[0].id;
  const sessionId = found.rows[0].checkout_session_id;
  const current = await query(
    `UPDATE orders SET status = 'paid', paid_at = COALESCE(paid_at, NOW())
     WHERE order_number = $1 AND status = 'pending_payment'
     RETURNING id, buyer_id`,
    [orderNumber],
  );
  if (sessionId) {
    const leftover = await query(
      `SELECT COUNT(*)::int AS n FROM orders WHERE checkout_session_id = $1 AND status = 'pending_payment'`,
      [sessionId],
    );
    if (Number(leftover.rows[0]?.n || 0) === 0) {
      await query(`UPDATE checkout_sessions SET status = 'paid', paid_at = COALESCE(paid_at, NOW()) WHERE id = $1`, [sessionId]);
    }
  }
  for (const row of current.rows) {
    await deductPaidStock(row.id);
    await query(
      `INSERT INTO order_history (order_id, status_from, status_to, notes)
       VALUES ($1, 'pending_payment', 'paid', $2)`,
      [row.id, notes],
    );
    await onOrderPaid(row.id);
  }
  const buyerId = current.rows[0]?.buyer_id || found.rows[0].buyer_id;
  if (buyerId) {
    await query(
      `DELETE FROM cart_items
       WHERE user_id = $1
         AND listing_id IN (SELECT listing_id FROM order_items WHERE order_id = $2)`,
      [buyerId, orderId],
    );
  }
  return current.rows[0] || found.rows[0];
}

export async function handlePayments(req, method, urlPath, headers, body, ipAddress, userAgent) {
  const url = new URL(`http://localhost${urlPath}`);
  const pathParts = url.pathname.replace("/api/v1/payments", "").split("/").filter(Boolean);

  try {
    if (method === "POST" && pathParts[0] === "initiate") {
      const token = tokenFromHeaders(headers);
      const auth = token ? await validateToken(token) : null;
      if (!auth) {
        return { status: 401, body: { error: "Unauthorized" } };
      }
      await ensureCheckoutSessionTables();
      return await initiatePayment(body, auth.userId, ipAddress, userAgent, headers, auth.email);
    }

    if (method === "GET" && pathParts[0] === "status" && pathParts[1]) {
      const token = tokenFromHeaders(headers);
      const auth = token ? await validateToken(token) : null;
      if (!auth) {
        return { status: 401, body: { error: "Unauthorized" } };
      }
      return await getPaymentStatus(pathParts[1], auth.userId);
    }

    if (method === "POST" && pathParts[0] === "getpay" && pathParts[1] === "verify") {
      return await verifyGetpayReturn(body);
    }

    if (method === "POST" && pathParts[0] === "webhook" && pathParts[1] === "getpay") {
      return await handleWebhook("getpay", body, headers);
    }

    return { status: 404, body: { error: "Not found" } };
  } catch (error) {
    console.error("Payment API error:", error);
    return { status: 500, body: { error: "Internal server error" } };
  }
}

async function validateToken(token) {
  const hash = createHash("sha256").update(token).digest("hex");
  const result = await query(
    `SELECT u.id as user_id, u.email FROM auth_sessions s
     JOIN users u ON s.user_id = u.id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
    [hash],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { ...row, userId: Number(row.user_id), user_id: Number(row.user_id) };
}

async function initiatePayment(data, userId, ipAddress, userAgent, headers = {}, email = "") {
  const { order_id } = data;
  if (!order_id) {
    return { status: 400, body: { error: "order_id is required" } };
  }

  const orderResult = await query(
    `SELECT * FROM orders WHERE id = $1 AND buyer_id = $2 AND status = 'pending_payment'`,
    [order_id, userId],
  );
  if (!orderResult.rows[0]) {
    return { status: 404, body: { error: "Order not found or already paid" } };
  }

  if (!getpayConfigured()) {
    return { status: 503, body: { error: "NMB GetPay is not configured (GETPAY_PAP_INFO and GETPAY_OPR_KEY)" } };
  }
  const cfg = getpayConfig(process.env, headers);
  if (!String(cfg.insKey || "").trim()) {
    return {
      status: 503,
      body: {
        error:
          "NMB GetPay is missing GETPAY_INS_KEY. Card auth will fail with 'No Data Present' until this key is configured.",
      },
    };
  }

  const order = orderResult.rows[0];
  const payAmount = order.total_amount;
  const sessionId = order.checkout_session_id || null;

  const paymentResult = await query(
    `INSERT INTO payments (order_id, checkout_session_id, gateway, amount, status, ip_address, user_agent)
     VALUES ($1, $2, 'getpay', $3, 'pending', $4, $5)
     RETURNING id`,
    [order_id, sessionId, payAmount, ipAddress, userAgent],
  );
  const paymentId = paymentResult.rows[0].id;
  const clientRequestId = getpayClientRequestId(paymentId);
  await query(`UPDATE payments SET gateway_response = $2::jsonb WHERE id = $1`, [
    paymentId,
    JSON.stringify({ clientRequestId }),
  ]);

  const frontend = publicFrontend(headers);
  const options = sdkOptions({
    amount: payAmount,
    clientRequestId,
    headers,
    userInfo: getpayUserInfo(order, email),
    orderHtml: `<div style="font-family:Arial,sans-serif"><h3>Order ${order.order_number}</h3><p>NPR ${Number(payAmount).toFixed(2)}</p></div>`,
  });

  return {
    status: 200,
    body: {
      kind: "sdk",
      payment_id: paymentId,
      payment_url: `${frontend}/checkout/getpay/pay`,
      gateway: "getpay",
      amount: payAmount,
      checkout_session_id: sessionId,
      sdk: {
        scriptUrl: cfg.bundleUrl,
        payPath: "/checkout/getpay/pay",
        options,
      },
    },
  };
}

function merchantStatusPayload(json) {
  if (!json || typeof json !== "object") return {};
  if (json.data && typeof json.data === "object") return json.data;
  return json;
}

async function findGetpayPayment(clientRequestId) {
  if (!clientRequestId) return null;
  const found = await query(
    `SELECT p.id, p.amount, p.status, o.order_number
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.gateway = 'getpay' AND p.gateway_response->>'clientRequestId' = $1
     ORDER BY p.id DESC LIMIT 1`,
    [String(clientRequestId)],
  );
  return found.rows[0] || null;
}

export async function confirmGetpayToken(token) {
  const decoded = decodeGetpayToken(token);
  if (!decoded) {
    return { verified: false, error: "token_missing", status: null, payment_id: null, order_number: null };
  }
  const cfg = getpayConfig();
  if (decoded.oprSecret) {
    const expected = getpayOprSecret(cfg.oprKey, decoded.id);
    if (!sameSecret(expected, decoded.oprSecret)) {
      return { verified: false, error: "token_invalid", status: null, payment_id: null, order_number: null };
    }
  }
  const lookup = await getpayMerchantStatus(decoded.id);
  const data = merchantStatusPayload(lookup.json);
  const clientId = data.clientId || data.clientRequestId || data.client_request_id;
  const paidAmount = parseGatewayAmount(data.amount ?? data.price ?? data.txnAmount ?? data.txn_amount);
  const dataStatus = data.status || data.txnStatus || data.txn_status || lookup.json?.status;
  const payment = await findGetpayPayment(clientId);
  if (!payment) {
    return {
      verified: false,
      error: "payment_not_found",
      status: dataStatus || null,
      payment_id: null,
      order_number: null,
      lookup: lookup.json,
    };
  }
  const amountMatches = Number.isFinite(paidAmount) && sameAmount(paidAmount, payment.amount);
  const reused = await transactionUsedElsewhere("getpay", decoded.id, payment.id);
  const paid = getpayPaidStatus(dataStatus);
  const ok = Boolean(lookup.ok && paid && amountMatches && !reused);
  const payload = {
    clientRequestId: clientId,
    transaction_id: decoded.id,
    merchant_status: lookup.json,
    amount_matches: amountMatches,
    data_status: dataStatus,
  };
  if (ok) {
    await query(
      `UPDATE payments
       SET status = 'completed',
           gateway_transaction_id = COALESCE($1, gateway_transaction_id),
           completed_at = COALESCE(completed_at, NOW()),
           gateway_response = COALESCE(gateway_response, '{}'::jsonb) || $2::jsonb
       WHERE id = $3`,
      [decoded.id, JSON.stringify(payload), payment.id],
    );
    await markOrderPaid(payment.order_number, "Payment successful via NMB GetPay");
  } else {
    await query(
      `UPDATE payments
       SET gateway_response = COALESCE(gateway_response, '{}'::jsonb) || $1::jsonb
       WHERE id = $2 AND status != 'completed'`,
      [JSON.stringify(payload), payment.id],
    );
    if (getpayFailedStatus(dataStatus)) {
      await query(
        `UPDATE payments SET status = 'failed', failed_at = COALESCE(failed_at, NOW())
         WHERE id = $1 AND status != 'completed'`,
        [payment.id],
      );
    }
  }
  return {
    verified: ok,
    error: ok ? null : reused ? "replay" : !amountMatches ? "amount_mismatch" : paid ? "status_unconfirmed" : "not_paid",
    status: dataStatus || null,
    transaction_id: decoded.id,
    payment_id: payment.id,
    order_number: payment.order_number,
    lookup: lookup.json,
  };
}

async function verifyGetpayReturn(body) {
  const token = body?.token || body?.tokenInfo || body?.token_info;
  const result = await confirmGetpayToken(token);
  if (result.error === "token_missing") {
    return { status: 400, body: { error: "token is required", verified: false } };
  }
  if (result.error === "token_invalid") {
    return { status: 401, body: { error: "Invalid GetPay token", verified: false } };
  }
  return {
    status: 200,
    body: {
      verified: result.verified,
      status: result.status,
      order_number: result.order_number,
      payment_id: result.payment_id,
      error: result.error,
    },
  };
}

function webhookSecret() {
  return process.env.GETPAY_WEBHOOK_SECRET || process.env.PAYMENTS_WEBHOOK_SECRET || "";
}

export function webhookSignatureValid(gateway, payload, headers = {}) {
  const secret = webhookSecret();
  if (!secret) return { ok: false, reason: "secret_missing" };
  const sig = headers["x-getpay-signature"] || headers["x-webhook-signature"] || headers.signature;
  if (!sig) return { ok: false, reason: "signature_missing" };
  const expected = createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
  const given = Buffer.from(String(sig));
  const wanted = Buffer.from(expected);
  if (given.length === wanted.length && timingSafeEqual(given, wanted)) return { ok: true };
  return { ok: false, reason: "mismatch" };
}

export async function handleWebhook(gateway, payload, headers) {
  const body = payload || {};
  const verified = webhookSignatureValid(gateway, body, headers || {});
  if (!verified.ok) {
    return { status: 401, body: { error: "Invalid webhook signature" } };
  }
  const eventId = body.event_id || body.id || body.transaction_id;
  if (!eventId) {
    return { status: 400, body: { error: "transaction_id is required" } };
  }
  const signature = headers["x-getpay-signature"] || headers["x-webhook-signature"] || headers.signature || null;
  const inserted = await query(
    `INSERT INTO payment_webhooks (gateway, event_type, event_id, payload, signature, received_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (gateway, event_id) DO NOTHING
     RETURNING id`,
    [gateway, body.event_type || "payment", String(eventId), JSON.stringify(body), signature],
  );
  if (!inserted.rows[0]) {
    return { status: 200, body: { message: "Webhook already processed", replayed: true } };
  }
  if (body.token || body.tokenInfo) {
    await confirmGetpayToken(body.token || body.tokenInfo);
  }
  return { status: 200, body: { message: "Webhook processed", replayed: false } };
}

async function getPaymentStatus(paymentId, userId) {
  if (!/^\d+$/.test(String(paymentId))) {
    return { status: 404, body: { error: "Payment not found" } };
  }
  const result = await query(
    `SELECT p.id, p.order_id, p.gateway, p.amount, p.currency, p.status,
            p.initiated_at, p.completed_at, o.order_number, o.status as order_status
     FROM payments p
     JOIN orders o ON p.order_id = o.id
     WHERE p.id = $1 AND o.buyer_id = $2`,
    [paymentId, userId],
  );
  if (!result.rows[0]) {
    return { status: 404, body: { error: "Payment not found" } };
  }
  return { status: 200, body: { payment: result.rows[0] } };
}
