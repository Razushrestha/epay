const SESSION_KEY = "mero_getpay_checkout";
const PAYMENT_ID_KEY = "mero_getpay_pid";
const CANONICAL_ORIGIN = "https://meroauction.com";
const CANONICAL_WEBSITE_DOMAIN = "https://meroauction.com/";
const PAY_PATH = "/checkout/getpay/pay";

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
  if (!error) return "GetPay could not start the card form";
  if (typeof error === "string") return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object") {
    const row = error as { message?: unknown; error?: unknown; status?: unknown };
    const text = [row.message, row.error].filter(Boolean).map(String).join(" ");
    if (text) return text;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return "GetPay could not start the card form";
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
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(sdk));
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
    const existing = document.querySelector(`script[data-getpay-bundle="1"]`) as HTMLScriptElement | null;
    if (existing && window.GetPay) {
      resolve();
      return;
    }
    const script = existing || document.createElement("script");
    script.src = scriptUrl;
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
  return CANONICAL_WEBSITE_DOMAIN;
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
      if (typeof json.merchantUrl !== "string") return orig(input, init);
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

function originOptions(options: Record<string, unknown>) {
  const merchantUrl = CANONICAL_WEBSITE_DOMAIN;
  const siteOrigin = CANONICAL_ORIGIN;
  return {
    ...options,
    websiteDomain: merchantUrl,
    registeredMerchantUrl: merchantUrl,
    imageUrl: typeof options.imageUrl === "string" ? options.imageUrl : "",
    insKey: options.insKey ?? "",
    callbackUrl: {
      successUrl: `${siteOrigin}/payment/getpay/success`,
      failUrl: `${siteOrigin}/payment/getpay/fail`,
    },
    onSuccess: (data?: unknown) => {
      const token = tokenFromGetpayPayload(data) || tokenFromLocation();
      const query = token ? `?token=${encodeURIComponent(token)}` : "";
      window.location.replace(`${siteOrigin}/payment/getpay/success${query}`);
    },
    onError: (error: unknown) => {
      console.error("[getpay]", error);
      const token = tokenFromGetpayPayload(error) || tokenFromLocation();
      if (token) {
        window.location.replace(`${siteOrigin}/payment/getpay/fail?token=${encodeURIComponent(token)}`);
        return;
      }
      const message = getpayErrorMessage(error);
      window.location.replace(`/checkout?getpay=error&reason=${encodeURIComponent(message)}`);
    },
  };
}

function clearGetpayFlexSession() {
  try {
    for (const key of ["_CONTEXT", "_DET", "_AS", "_checkout_minioUrl", "payerAuthResponse"]) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
}

export async function startGetpayCheckout(sdk: GetpaySdkPayload) {
  if (typeof window === "undefined") return;
  const host = window.location.hostname;
  if (host === "www.meroauction.com" || (host === "meroauction.com" && window.location.protocol !== "https:")) {
    window.location.replace(`${CANONICAL_ORIGIN}${window.location.pathname}${window.location.search}${window.location.hash}`);
    return;
  }
  stashGetpaySdk(sdk);
  if (!onCanonicalPayPage()) {
    window.location.replace(getpayPayUrl());
    return;
  }
  clearGetpayFlexSession();
  installGetpayMerchantBridge(sdk);
  await loadGetpayBundle(sdk.scriptUrl);
  if (!window.GetPay) {
    throw new Error("GetPay SDK did not load");
  }
  const getpay = new window.GetPay(originOptions(sdk.options));
  getpay.initialize();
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

export function tokenFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return (
    params.get("token") ||
    params.get("tokenInfo") ||
    params.get("token_info") ||
    params.get("tokeninfo") ||
    hash.get("token") ||
    hash.get("tokenInfo") ||
    tokenFromGetpayPayload(window.history.state) ||
    ""
  );
}

export function breakOutOfIframe() {
  if (typeof window === "undefined") return false;
  if (window.top && window.top !== window.self) {
    window.top.location.href = window.self.location.href;
    return true;
  }
  return false;
}
