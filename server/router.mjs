import { pool, checkDb, initDb } from "./db.mjs";
import { handleIdentity } from "./identity.mjs";
import { handleCatalog } from "./catalog.mjs";
import { handleListings } from "./listings.mjs";
import { handleCart } from "./cart.mjs";
import { handlePayments } from "./payments.mjs";
import { handleNcmWebhook } from "./ncm.mjs";
import { handlePhase3, isPhase3Path } from "./phase3.mjs";
import { handlePhase4, isPhase4Path } from "./phase4.mjs";
import { attachAuctionStream } from "./auctions.mjs";
import { attachAdminQueuesStream } from "./staff.mjs";
import { corsAllowed, setSecurityHeaders, API_JSON_CSP } from "./security/cors.mjs";
import { rateLimit, RateLimitConfig } from "./security/rate-limit.mjs";

async function db() {
  if (!pool) await initDb();
  return pool;
}

const API_PREFIX = "/api/v1";

// KYC ID photos (front + back) are posted as JSON data URLs.
const MAX_JSON_BODY_BYTES = Number(process.env.MAX_JSON_BODY_BYTES || 90 * 1024 * 1024);

function setCors(req, res) {
  const origin = req.headers.origin;
  if (corsAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-session-id");
}

function json(req, res, status, body, extraHeaders = {}) {
  setCors(req, res);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Security-Policy": API_JSON_CSP,
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
  return true;
}

function isMultipart(req) {
  return String(req.headers["content-type"] || "").toLowerCase().includes("multipart/form-data");
}

async function readJson(req) {
  const chunks = [];
  let received = 0;
  for await (const chunk of req) {
    received += chunk.length;
    if (received > MAX_JSON_BODY_BYTES) {
      const err = new Error("Request body too large");
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const err = new Error("Invalid JSON body");
    err.status = 400;
    throw err;
  }
}

function readJsonIfNeeded(req, method) {
  if (!["POST", "PATCH", "PUT"].includes(method)) return null;
  if (isMultipart(req)) return null;
  return readJson(req);
}

function parseUrl(req) {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  return { pathname: url.pathname, searchParams: url.searchParams };
}

export async function handleRequest(req, res) {
  const { pathname, searchParams } = parseUrl(req);
  const method = req.method ?? "GET";
  setSecurityHeaders(res);

  if (method === "OPTIONS") {
    setCors(req, res);
    res.writeHead(204);
    res.end();
    return;
  }

  // Global per-IP throttle (health checks and long-lived SSE streams are exempt).
  if (pathname !== "/health" && !pathname.endsWith("/stream")) {
    const limited = rateLimit(req, RateLimitConfig.GLOBAL_API);
    if (limited) return json(req, res, limited.status, limited.body, limited.headers);
  }

  if (pathname === "/health" && method === "GET") {
    let db = false;
    try {
      db = await checkDb();
    } catch {
      db = false;
    }
    return json(req, res, 200, {
      status: "ok",
      service: "nexlo",
      runtime: "node",
      database: db ? "connected" : "unavailable",
      cdn: Boolean(process.env.CDN_PUBLIC_URL || process.env.NEXT_PUBLIC_CDN_URL),
    });
  }

  if (method === "GET" && (pathname === `${API_PREFIX}/categories` || pathname.startsWith(`${API_PREFIX}/categories/`))) {
    const suffix = pathname.slice(`${API_PREFIX}/categories`.length);
    const queryString = req.url?.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    const result = await handleCatalog(
      req,
      method,
      `${API_PREFIX}/catalog/categories${suffix}${queryString}`,
      req.headers,
      null,
      req.socket.remoteAddress || req.headers["x-forwarded-for"],
      req.headers["user-agent"],
    );
    return json(req, res, result.status, result.body);
  }

  // Catalog API (categories, brands, conditions, item specifics)
  if (pathname.startsWith(`${API_PREFIX}/catalog`)) {
    const ipAddress = req.socket.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];
    const body = await readJsonIfNeeded(req, method);
    
    const result = await handleCatalog(req, method, req.url || pathname, req.headers, body, ipAddress, userAgent);
    return json(req, res, result.status, result.body);
  }

  // Listings API (create, manage, search listings)
  if (pathname.startsWith(`${API_PREFIX}/listings`)) {
    const ipAddress = req.socket.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];
    const body = await readJsonIfNeeded(req, method);
    
    const result = await handleListings(req, method, req.url || pathname, req.headers, body, ipAddress, userAgent);
    return json(req, res, result.status, result.body);
  }

  // Cart & Checkout API (cart management, checkout flow, orders)
  if (pathname.startsWith(`${API_PREFIX}/cart`)) {
    const ipAddress = req.socket.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];
    const body = await readJsonIfNeeded(req, method);
    
    const result = await handleCart(req, method, req.url || pathname, req.headers, body, ipAddress, userAgent);
    return json(req, res, result.status, result.body);
  }

  const streamMatch = pathname.match(/^\/api\/v1\/auctions\/([^/]+)\/stream$/);
  if (method === "GET" && streamMatch) {
    setCors(req, res);
    attachAuctionStream(req, res, streamMatch[1]);
    return;
  }

  if (method === "GET" && pathname === `${API_PREFIX}/admin/queues/stream`) {
    setCors(req, res);
    await attachAdminQueuesStream(req, res, searchParams);
    return;
  }

  if (pathname.startsWith(`${API_PREFIX}/`)) {
    const pathParts = pathname.replace(`${API_PREFIX}/`, "").split("/").filter(Boolean);
    if (isPhase4Path(pathParts)) {
      const body = ["POST", "PATCH", "PUT", "DELETE"].includes(method) && !isMultipart(req) ? await readJson(req) : {};
      const result = await handlePhase4(req, method, pathParts, body);
      if (result) return json(req, res, result.status, result.body);
    }
    if (isPhase3Path(pathParts)) {
      const body = ["POST", "PATCH", "PUT", "DELETE"].includes(method) && !isMultipart(req) ? await readJson(req) : {};
      const result = await handlePhase3(req, method, pathParts, body);
      if (result) return json(req, res, result.status, result.body);
    }
  }

  if (method === "POST" && pathname === `${API_PREFIX}/webhooks/ncm`) {
    const body = await readJsonIfNeeded(req, method);
    const result = await handleNcmWebhook(body, searchParams, req.headers);
    return json(req, res, result.status, result.body);
  }

  // Payments API (eSewa, Khalti integration, callbacks, webhooks)
  if (pathname.startsWith(`${API_PREFIX}/payments`)) {
    const ipAddress = req.socket.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];
    const body = await readJsonIfNeeded(req, method);
    
    const result = await handlePayments(req, method, req.url || pathname, req.headers, body, ipAddress, userAgent);
    
    // Handle redirects
    if (result.status === 302 && result.headers?.Location) {
      res.writeHead(302, result.headers);
      res.end();
      return;
    }
    if (result.headers?.['Content-Type']?.includes('text/html')) {
      res.writeHead(result.status, result.headers);
      res.end(result.body);
      return;
    }
    
    return json(req, res, result.status, result.body);
  }

  // Static file serving for uploads - NO LONGER NEEDED
  // Images are now served directly from Neon Object Storage (S3)
  // URLs in database point directly to S3 endpoints with public_read access
  /* 
  if (pathname.startsWith('/uploads/') && method === 'GET') {
    // This code is kept for reference but is no longer active
    // Images are served from: ${AWS_ENDPOINT_URL_S3}/uploads/listings/...
  }
  */

  await handleIdentity(req, res, { json, readJson, pathname, method, searchParams });
  if (res.headersSent) return;

  return json(req, res, 404, { error: "Not found" });
}
