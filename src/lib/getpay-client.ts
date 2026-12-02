const SESSION_KEY = "mero_getpay_checkout";

export type GetpaySdkPayload = {
  scriptUrl: string;
  payPath: string;
  options: Record<string, unknown>;
};

declare global {
  interface Window {
    GetPay?: new (options: Record<string, unknown>) => { initialize: () => void };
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

function originOptions(options: Record<string, unknown>) {
  const origin = window.location.origin;
  return {
    ...options,
    websiteDomain: origin,
    imageUrl: `${origin}/logo.png`,
    insKey: options.insKey ?? "",
    callbackUrl: {
      successUrl: `${origin}/payment/getpay/success`,
      failUrl: `${origin}/payment/getpay/fail`,
    },
    onSuccess: () => {
      window.location.href = "/checkout/getpay/pay";
    },
    onError: (error: unknown) => {
      console.error("[getpay]", error);
      const message = error instanceof Error ? error.message : "GetPay could not start";
      window.location.href = `/checkout?cancelled=1&reason=${encodeURIComponent(message)}`;
    },
  };
}

export async function startGetpayCheckout(sdk: GetpaySdkPayload) {
  stashGetpaySdk(sdk);
  await loadGetpayBundle(sdk.scriptUrl);
  if (!window.GetPay) {
    throw new Error("GetPay SDK did not load");
  }
  const getpay = new window.GetPay(originOptions(sdk.options));
  getpay.initialize();
}

export async function handleGetpayInitiate(body: { kind?: string; payment_url?: string; sdk?: GetpaySdkPayload }) {
  if (body.kind === "sdk" && body.sdk) {
    await startGetpayCheckout(body.sdk);
    return;
  }
  if (body.payment_url) {
    window.location.href = body.payment_url;
  }
}

export function tokenFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return params.get("token") || params.get("tokenInfo") || params.get("token_info") || hash.get("token") || "";
}

export function breakOutOfIframe() {
  if (typeof window === "undefined") return false;
  if (window.top && window.top !== window.self) {
    window.top.location.href = window.self.location.href;
    return true;
  }
  return false;
}
