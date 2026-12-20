const SESSION_KEY = "mero_getpay_checkout";
const PAYMENT_ID_KEY = "mero_getpay_pid";
const CANONICAL_ORIGIN = "https://meroauction.com";
const REGISTERED_MERCHANT_URL = "https://meroauction.com";
const PAY_PATH = "/checkout/getpay/pay";
const NCHL_BUNDLE = "https://minio-getpay.nchl.com.np/getpay-cdn/webcheckout/v5/bundle.js";
const NCHL_UAT_BASE = "https://uat-bank-getpay.nchl.com.np/ecom-web-checkout/v1/secure-merchant/transactions";

function canonicalGetpayBundle(scriptUrl: string) {
  if (/ecom-getpay\.nchl\.com\.np/i.test(scriptUrl)) return scriptUrl;
  return NCHL_BUNDLE;
}

function canonicalGetpayBase(baseUrl: unknown) {
  const raw = String(baseUrl || "");
  if (/ecom-getpay\.nchl\.com\.np/i.test(raw) && !/uat/i.test(raw)) return raw.replace(/\/$/, "");
  return NCHL_UAT_BASE;
}

function getpayPayUrl() {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return `${window.location.origin}${PAY_PATH}`;
    }
  }
  return `${CANONICAL_ORIGIN}${PAY_PATH}`;
}

function onCanonicalPayPage() {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return window.location.pathname === PAY_PATH;
  }
  return (
    window.location.protocol === "https:" &&
    host === "meroauction.com" &&
    window.location.pathname === PAY_PATH
  );
}

function getpayErrorMessage(error: unknown) {
  if (!error) return "The bank payment form could not start. You were not charged.";
  let text = "";
  if (typeof error === "string") text = error;
  else if (error instanceof Error && error.message) text = error.message;
  else if (typeof error === "object") {
    const row = error as { message?: unknown; error?: unknown; status?: unknown };
    text = [row.message, row.error].filter(Boolean).map(String).join(" ");
  }
  if (/failed to fetch|networkerror|load failed|network request/i.test(text)) {
    return "The bank payment form could not load. You were not charged. Tap Pay Now to try again.";
  }
  if (/validate merchant/i.test(text)) {
    return "The bank could not verify this site as the registered merchant. Pay on https://meroauction.com. You were not charged.";
  }
  if (text.trim()) return text;
  try {
    return JSON.stringify(error);
  } catch {
    return "The bank payment form could not start. You were not charged.";
  }
}

export type GetpaySdkPayload = {
  scriptUrl: string;
  payPath: string;
  options: Record<string, unknown>;
};

declare global {
  interface Window {
    GetPay?: new (options: Record<string, unknown>) => { initialize: () => void };
    __meroGetpayFetchPatched?: boolean;
  }
}

export function stashGetpaySdk(sdk: GetpaySdkPayload) {
  const next: GetpaySdkPayload = {
    ...sdk,
    scriptUrl: canonicalGetpayBundle(sdk.scriptUrl),
    options: {
      ...(sdk.options || {}),
      baseUrl: canonicalGetpayBase(sdk.options?.baseUrl),
    },
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
}

export function readGetpaySdk(): GetpaySdkPayload | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as GetpaySdkPayload;
  } catch {
    return null;
  }
}

export function loadGetpayBundle(scriptUrl: string) {
  return new Promise<void>((resolve, reject) => {
    const src = canonicalGetpayBundle(scriptUrl);
    const existing = document.querySelector(`script[data-getpay-bundle="1"]`) as HTMLScriptElement | null;
    if (existing && /finpos\.global/i.test(existing.src)) {
      existing.remove();
      delete window.GetPay;
    } else if (existing && window.GetPay) {
      resolve();
      return;
    }
    const script = (document.querySelector(`script[data-getpay-bundle="1"]`) as HTMLScriptElement | null) || document.createElement("script");
    script.src = src;
    script.defer = true;
    script.dataset.getpayBundle = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load GetPay checkout"));
    if (!existing) document.head.appendChild(script);
  });
}

function requestUrl(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function isGetpayApi(url: string) {
  return /nchl\.com\.np|finpos\.global|getpay/i.test(url);
}

function registeredMerchantUrl(_options: Record<string, unknown> = {}) {
  return REGISTERED_MERCHANT_URL;
}

async function sha256Base64(...parts: string[]) {
  const encoded = parts.map((part) => new TextEncoder().encode(part));
  const total = encoded.reduce((sum, chunk) => sum + chunk.length, 0);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of encoded) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const raw = new Uint8Array(digest);
  let binary = "";
  for (const value of raw) binary += String.fromCharCode(value);
  return btoa(binary);
}

async function getpayOprHeader(oprKey: string, papInfo: string, merchantUrl: string, requestDt: string) {
  const body = { papInfo, merchantUrl, requestDt };
  const inner = await sha256Base64(oprKey, JSON.stringify(body));
  return sha256Base64(requestDt, inner);
}

function installGetpayMerchantBridge(sdk: GetpaySdkPayload | null) {
  if (typeof window === "undefined" || window.__meroGetpayFetchPatched) return;
  const oprKey = String(sdk?.options?.oprKey || "");
  const merchantUrl = registeredMerchantUrl(sdk?.options || {});
  if (!oprKey || !merchantUrl) return;
  window.__meroGetpayFetchPatched = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    if (!isGetpayApi(url)) return orig(input, init);
    return (async () => {
      let method = init?.method || (input instanceof Request ? input.method : "GET");
      let headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      let bodyText = "";
      if (typeof init?.body === "string") bodyText = init.body;
      else if (input instanceof Request) bodyText = await input.clone().text();
      if (!bodyText) return orig(input, init);
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(bodyText) as Record<string, unknown>;
      } catch {
        return orig(input, init);
      }
      // NCHL enrolls https://meroauction.com with no trailing slash. A slash returns
      // "Failed to validate merchant Url". websiteDomain must match that same origin.
      if (
        !/\/validate-merchant(?:\?|$)/i.test(url) ||
        typeof json.merchantUrl !== "string"
      ) {
        return orig(input, init);
      }
      json.merchantUrl = merchantUrl;
      const nextBody = JSON.stringify(json);
      const papInfo = String(json.papInfo || "");
      const requestDt = String(json.requestDt || "");
      if (papInfo && requestDt) {
        headers.set("opr-secret", await getpayOprHeader(oprKey, papInfo, merchantUrl, requestDt));
      }
      headers.set("Content-Type", "application/json");
      return orig(url, { method, headers, body: nextBody });
    })();
  };
}

function checkoutOrigin() {
  if (typeof window === "undefined") return CANONICAL_ORIGIN;
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") return window.location.origin;
  return CANONICAL_ORIGIN;
}

function originOptions(options: Record<string, unknown>) {
  const siteOrigin = checkoutOrigin();
  const insKey = typeof options.insKey === "string" ? options.insKey.trim() : "";
  return {
    ...options,
    baseUrl: canonicalGetpayBase(options.baseUrl),
    websiteDomain: siteOrigin,
    registeredMerchantUrl: REGISTERED_MERCHANT_URL,
    imageUrl: typeof options.imageUrl === "string" ? options.imageUrl : "",
    ...(insKey ? { insKey } : {}),
    callbackUrl: {
      successUrl: `${siteOrigin}/payment/getpay/success`,
      failUrl: `${siteOrigin}/payment/getpay/fail`,
    },
    onSuccess: () => {
      if (onCanonicalPayPage()) return;
      window.location.href = getpayPayUrl();
    },
    onError: (error: unknown) => {
      console.error("[getpay]", error);
      const message = getpayErrorMessage(error);
      window.location.replace(`/checkout?getpay=error&reason=${encodeURIComponent(message)}`);
    },
  };
}

function ensureCheckoutMount(hidden: boolean) {
  let el = document.getElementById("checkout");
  if (!el) {
    el = document.createElement("div");
    el.id = "checkout";
    document.body.appendChild(el);
  }
  if (hidden) el.setAttribute("hidden", "");
  else el.removeAttribute("hidden");
  return el;
}

function forceCanonicalHost() {
  const host = window.location.hostname;
  if (host === "www.meroauction.com" || (host === "meroauction.com" && window.location.protocol !== "https:")) {
    window.location.replace(`${CANONICAL_ORIGIN}${window.location.pathname}${window.location.search}${window.location.hash}`);
    return true;
  }
  return false;
}

async function bootGetpaySdk(sdk: GetpaySdkPayload) {
  installGetpayMerchantBridge(sdk);
  await loadGetpayBundle(sdk.scriptUrl);
  if (!window.GetPay) {
    throw new Error("GetPay SDK did not load");
  }
  return new window.GetPay(originOptions(sdk.options));
}

/** Page 1: cart/checkout button. initialize() only validates, then onSuccess opens the payment page. */
export async function startGetpayCheckout(sdk: GetpaySdkPayload) {
  if (typeof window === "undefined") return;
  if (forceCanonicalHost()) return;
  stashGetpaySdk(sdk);
  if (onCanonicalPayPage()) {
    await mountGetpayPaymentPage();
    return;
  }
  ensureCheckoutMount(true);
  const getpay = await bootGetpaySdk(sdk);
  getpay.initialize();
}

/** Page 2: payment.html. Load the bundle only. Do not call initialize() again. */
export async function mountGetpayPaymentPage() {
  if (typeof window === "undefined") return;
  if (forceCanonicalHost()) return;
  const sdk = readGetpaySdk();
  if (!sdk?.scriptUrl) {
    throw new Error("GetPay session expired. Go back to checkout and tap Pay Now again.");
  }
  ensureCheckoutMount(false);
  installGetpayMerchantBridge(sdk);
  await loadGetpayBundle(sdk.scriptUrl);
}

export function prepareGetpayPayPage() {
  installGetpayMerchantBridge(readGetpaySdk());
}

export async function handleGetpayInitiate(body: {
  kind?: string;
  payment_url?: string;
  payment_id?: number;
  sdk?: GetpaySdkPayload;
}) {
  if (body.payment_id) {
    try {
      sessionStorage.setItem(PAYMENT_ID_KEY, String(body.payment_id));
    } catch {
      /* ignore */
    }
  }
  if (body.kind === "sdk" && body.sdk) {
    stashGetpaySdk(body.sdk);
    await startGetpayCheckout(body.sdk);
    return;
  }
  if (body.payment_url) {
    window.location.href = body.payment_url;
  }
}

export function readGetpayPaymentId() {
  try {
    return sessionStorage.getItem(PAYMENT_ID_KEY);
  } catch {
    return null;
  }
}

function tokenFromGetpayPayload(data: unknown): string {
  if (!data) return "";
  if (typeof data === "string" && data.length > 8) return data;
  if (typeof data !== "object") return "";
  const row = data as Record<string, unknown>;
  for (const key of ["token", "tokenInfo", "token_info", "returnToken", "return_token"]) {
    if (typeof row[key] === "string" && row[key]) return String(row[key]);
  }
  if (row.data) return tokenFromGetpayPayload(row.data);
  const id = row.id ?? row.transactionId ?? row.transaction_id;
  const secret = row.oprSecret ?? row.opr_secret;
  if (typeof id === "string" && typeof secret === "string" && id && secret) {
    try {
      return btoa(JSON.stringify({ id, oprSecret: secret }));
    } catch {
      return "";
    }
  }
  return "";
}

export type GetpayVerifyResult = {
  verified?: boolean;
  status?: string | null;
  order_number?: string | null;
  payment_id?: number | null;
  error?: string | null;
};

/** Success and fail both return ?token=; merchant-status is the source of truth. */
export async function verifyGetpayReturnToken(apiBase: string, token = tokenFromLocation()) {
  if (!token) return { verified: false, error: "token_missing", status: null } as GetpayVerifyResult;
  const res = await fetch(`${apiBase}/api/v1/payments/getpay/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, tokenInfo: token }),
  });
  return (await res.json().catch(() => ({}))) as GetpayVerifyResult;
}

export function tokenFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const fromQuery =
    params.get("token") ||
    params.get("tokenInfo") ||
    params.get("token_info") ||
    params.get("tokeninfo") ||
    hash.get("token") ||
    hash.get("tokenInfo") ||
    hash.get("token_info") ||
    "";
  if (fromQuery) return fromQuery;
  const id = params.get("id") || hash.get("id");
  if (id) return id;
  return tokenFromGetpayPayload(window.history.state) || "";
}

export function breakOutOfIframe() {
  if (typeof window === "undefined") return false;
  if (window.top !== window.self) {
    window.top!.location = window.self.location.href;
    return true;
  }
  return false;
}
