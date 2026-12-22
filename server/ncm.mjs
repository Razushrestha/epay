/**
 * Nepal Can Move courier. Demo host first; live token only after demo works.
 * Create is not idempotent and NCM cannot look up vref_id, so a timed-out create is not retried.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { query } from "./db.mjs";
import { notify } from "./notify.mjs";

const DEMO_BASE = "https://demo.nepalcanmove.com";

export function ncmConfig(env = process.env) {
  const token = String(env.NCM_API_TOKEN || "").trim();
  const baseUrl = String(env.NCM_BASE_URL || DEMO_BASE).trim().replace(/\/$/, "");
  const webhookSecret = String(env.NCM_WEBHOOK_SECRET || "").trim();
  const defaultOrigin = String(env.NCM_DEFAULT_ORIGIN_BRANCH || "TINKUNE").trim();
  return { token, baseUrl, webhookSecret, defaultOrigin, configured: Boolean(token) };
}

export function ncmConfigured(env = process.env) {
  return ncmConfig(env).configured;
}

function sameSecret(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  if (!a.length || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function ncmFetch(path, { method = "GET", body, authScheme = "Token" } = {}) {
  const cfg = ncmConfig();
  if (!cfg.token) {
    const err = new Error("Nepal Can Move is not configured");
    err.status = 503;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `${authScheme} ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const raw = await res.text();
    let json = {};
    try {
      json = raw ? JSON.parse(raw) : {};
    } catch {
      json = { Message: raw };
    }
    if (res.status === 401 && authScheme === "Token") {
      return ncmFetch(path, { method, body, authScheme: "Bearer" });
    }
    if (!res.ok) {
      const detail = json.Error ? JSON.stringify(json.Error) : json.detail || json.Message || raw;
      const err = new Error(`NCM ${res.status}: ${detail}`);
      err.status = 502;
      err.payload = json;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function parseBranchRows(json) {
  let rows = Array.isArray(json) ? json : json?.data || [];
  if (typeof rows === "string") {
    try {
      rows = JSON.parse(rows);
    } catch {
      rows = [];
    }
  }
  return (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      code: String(row.code || row[1] || ""),
      name: String(row.name || row[0] || ""),
    }))
    .filter((row) => row.name);
}

export async function listNcmBranches() {
  try {
    return parseBranchRows(await ncmFetch("/api/v1/branches"));
  } catch {
    return parseBranchRows(await ncmFetch("/api/v1/branchlist"));
  }
}

export async function ncmShippingRate(origin, destination, type = "Pickup/Collect") {
  const params = new URLSearchParams({ creation: origin, destination, type });
  return ncmFetch(`/api/v1/shipping-rate?${params}`);
}

export async function createNcmOrder(payload) {
  return ncmFetch("/api/v1/order/create", { method: "POST", body: payload });
}

export async function ncmOrderDetail(orderId) {
  return ncmFetch(`/api/v1/order?id=${encodeURIComponent(orderId)}`);
}

export function matchBranch(branches, city) {
  const needle = String(city || "").trim().toUpperCase();
  if (!needle) return "";
  const exact = branches.find((b) => b.name.toUpperCase() === needle);
  if (exact) return exact.name;
  const partial = branches.find((b) => needle.includes(b.name.toUpperCase()) || b.name.toUpperCase().includes(needle));
  return partial?.name || "";
}

export function webhookAuthorized(searchParams, headers = {}) {
  const cfg = ncmConfig();
  if (!cfg.webhookSecret) return false;
  const token = searchParams.get("token") || headers["x-ncm-webhook-token"] || "";
  return sameSecret(token, cfg.webhookSecret);
}

function orderIdsFromPayload(body) {
  const ids = [];
  if (body?.order_id) ids.push(String(body.order_id));
  if (Array.isArray(body?.order_ids)) {
    for (const id of body.order_ids) ids.push(String(id));
  }
  for (const key of ["customer_order", "refund_order", "exchange_order"]) {
    if (body?.[key]?.order_id) ids.push(String(body[key].order_id));
  }
  return [...new Set(ids.filter(Boolean))];
}

function eventKey(body) {
  return createHash("sha256").update(JSON.stringify(body || {})).digest("hex");
}

async function findShipment(ncmOrderId) {
  const { rows } = await query(
    `SELECT s.*, o.buyer_id, o.order_number, o.status AS order_status
     FROM shipments s
     JOIN orders o ON o.id = s.order_id
     WHERE s.ncm_order_id = $1
     LIMIT 1`,
    [String(ncmOrderId)],
  );
  return rows[0] || null;
}

async function addTracking(shipmentId, status, note) {
  await query(`INSERT INTO tracking_events (shipment_id, status, note) VALUES ($1,$2,$3)`, [shipmentId, status, note]).catch(() => {});
}

async function freezeEscrow(orderId, note) {
  await query(
    `UPDATE escrow_holds SET status = 'frozen' WHERE order_id = $1 AND status <> 'released'`,
    [orderId],
  ).catch(() => {});
  await query(
    `INSERT INTO order_history (order_id, status_from, status_to, notes)
     SELECT id, status, status, $2 FROM orders WHERE id = $1`,
    [orderId, note],
  ).catch(() => {});
}

const TRANSIT_EVENTS = new Set([
  "pickup_completed",
  "dropoff_collected",
  "order_dispatched",
  "order_arrived",
  "sent_for_delivery",
  "returned_to_warehouse",
]);

const RETURN_EVENTS = new Set(["order_marked_rtv", "send_to_vendor", "rtv_delivery", "refund_initiated", "exchange_initiated"]);

export async function applyNcmEvent(body) {
  if (body?.test) return { ok: true, test: true };

  const event = String(body?.event || "");
  const key = eventKey(body);
  const inserted = await query(
    `INSERT INTO ncm_webhook_events (event_key, event, ncm_order_id, payload)
     VALUES ($1,$2,$3,$4::jsonb)
     ON CONFLICT (event_key) DO NOTHING
     RETURNING id`,
    [key, event || null, orderIdsFromPayload(body)[0] || null, JSON.stringify(body || {})],
  );
  if (!inserted.rows[0]) return { ok: true, duplicate: true };

  const ids = orderIdsFromPayload(body);
  for (const ncmOrderId of ids) {
    const shipment = await findShipment(ncmOrderId);
    if (!shipment) continue;
    const label = String(body.status || event || "NCM update");
    await query(`UPDATE shipments SET ncm_status = $2, status = CASE WHEN $3 THEN 'in_transit' ELSE status END WHERE id = $1`, [
      shipment.id,
      label,
      TRANSIT_EVENTS.has(event),
    ]);
    await addTracking(shipment.id, event || "ncm", label);

    if (event === "delivery_completed") {
      await query(`UPDATE shipments SET status = 'delivered', delivered_at = COALESCE(delivered_at, NOW()), ncm_delivery_charge = COALESCE($2, ncm_delivery_charge) WHERE id = $1`, [
        shipment.id,
        body.delivery_charge == null ? null : Number(body.delivery_charge),
      ]);
      await notify(
        shipment.buyer_id,
        "delivered",
        "Parcel delivered by NCM",
        "Nepal Can Move marked this parcel delivered. Confirm received to release escrow.",
        `/orders/${shipment.order_number}`,
      );
    }

    if (RETURN_EVENTS.has(event)) {
      await query(`UPDATE shipments SET status = 'failed' WHERE id = $1`, [shipment.id]);
      await freezeEscrow(shipment.order_id, `NCM ${label}. Escrow frozen.`);
      await notify(shipment.buyer_id, "return", "Delivery returned", `NCM reported ${label}. Escrow stays held.`, `/orders/${shipment.order_number}`);
    }
  }
  return { ok: true };
}

export async function handleNcmWebhook(body, searchParams, headers) {
  if (!webhookAuthorized(searchParams, headers)) {
    return { status: 401, body: { error: "Invalid webhook token" } };
  }
  try {
    const result = await applyNcmEvent(body || {});
    return { status: 200, body: { status: "received", ...result } };
  } catch (err) {
    console.error("[ncm] webhook", err.message);
    return { status: 500, body: { error: "processing failed" } };
  }
}

export async function shipOrderWithNcm(order, sellerId, body = {}) {
  if (!ncmConfigured()) {
    return { status: 503, body: { error: "Nepal Can Move is not configured" } };
  }
  const existing = await query(
    `SELECT id, ncm_order_id FROM shipments WHERE order_id = $1 AND seller_id = $2 AND ncm_order_id IS NOT NULL LIMIT 1`,
    [order.id, sellerId],
  );
  if (existing.rows[0]) {
    return { status: 409, body: { error: "This order already has an NCM parcel", ncm_order_id: existing.rows[0].ncm_order_id } };
  }

  const phone = String(order.shipping_phone || "").replace(/\D/g, "");
  if (phone.length < 10) {
    return { status: 400, body: { error: "Buyer phone is required before creating an NCM parcel" } };
  }
  const address = [order.shipping_address_line1, order.shipping_address_line2, order.shipping_city].filter(Boolean).join(", ");
  if (!address) return { status: 400, body: { error: "Buyer address is required before creating an NCM parcel" } };

  const branches = await listNcmBranches();
  const policy = await query(`SELECT ncm_origin_branch FROM shipping_policies WHERE seller_id = $1`, [sellerId]).catch(() => ({ rows: [] }));
  const origin = String(body.originBranch || policy.rows[0]?.ncm_origin_branch || ncmConfig().defaultOrigin).trim();
  const destination = String(body.destinationBranch || matchBranch(branches, order.shipping_city) || "").trim();
  if (!origin || !destination) {
    return { status: 400, body: { error: "Choose the NCM origin and destination branches" } };
  }

  const itemTitle = Array.isArray(order.items) ? order.items.map((item) => item.title).filter(Boolean).join(", ") : "MeroAuction order";
  let created;
  try {
    created = await createNcmOrder({
      name: String(order.shipping_name || "Customer").slice(0, 80),
      phone,
      cod_charge: "0",
      address: address.slice(0, 180),
      fbranch: origin,
      branch: destination,
      package: itemTitle.slice(0, 80) || "MeroAuction order",
      vref_id: String(order.order_number || order.id),
      instruction: "Prepaid MeroAuction order. Do not collect cash.",
      delivery_type: String(body.deliveryType || "Door2Door"),
      weight: String(body.weight || "1"),
    });
  } catch (err) {
    if (err.name === "AbortError") {
      return { status: 504, body: { error: "NCM create timed out. Check the NCM portal before trying again. A retry can create a second parcel." } };
    }
    return { status: err.status || 502, body: { error: err.message } };
  }

  const ncmOrderId = String(created.orderid || "");
  if (!ncmOrderId) return { status: 502, body: { error: "NCM did not return an order id" } };

  return {
    status: 200,
    body: {
      ncm_order_id: ncmOrderId,
      delivery_charge: created.delivery_charge ?? null,
      delivery_type: created.delivery_type || null,
      carrier: "NCM",
      trackingNumber: ncmOrderId,
    },
  };
}

export async function pollNcmShipments() {
  if (!ncmConfigured()) return { checked: 0 };
  const { rows } = await query(
    `SELECT id, order_id, ncm_order_id, ncm_status
     FROM shipments
     WHERE ncm_order_id IS NOT NULL AND status NOT IN ('delivered', 'failed')
     ORDER BY id DESC
     LIMIT 20`,
  ).catch(() => ({ rows: [] }));
  let checked = 0;
  for (const row of rows) {
    try {
      const detail = await ncmOrderDetail(row.ncm_order_id);
      checked += 1;
      const status = String(detail.last_delivery_status || "");
      if (!status || status === row.ncm_status) continue;
      await query(`UPDATE shipments SET ncm_status = $2, ncm_track_id = COALESCE($3, ncm_track_id) WHERE id = $1`, [
        row.id,
        status,
        detail.trackid || null,
      ]);
      await addTracking(row.id, "ncm_poll", status);
      if (/^delivered$/i.test(status) && String(detail.vendor_return) !== "True") {
        await applyNcmEvent({
          event: "delivery_completed",
          order_id: String(row.ncm_order_id),
          status: "Delivered",
          delivery_charge: detail.delivery_charge || null,
          timestamp: new Date().toISOString(),
          source: "poll",
        });
      }
    } catch (err) {
      console.error("[ncm] poll", row.ncm_order_id, err.message);
    }
  }
  return { checked };
}
