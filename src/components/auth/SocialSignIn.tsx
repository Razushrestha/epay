"use client";

import { useEffect, useState } from "react";
import { apiBase, apiUnreachableMessage, setToken } from "@/lib/account-api";
import { emailError } from "@/lib/email";
import { explainGoogleSignInError } from "@/lib/google-signin";

type SocialStep = {
  step?: string;
  challengeToken?: string;
  token?: string;
  method?: string;
  sent?: boolean;
  deliveryError?: string;
};
export type SocialChallenge = { challengeToken: string; method: string; sent?: boolean; deliveryError?: string };
type Provider = "google" | "apple" | "facebook";
type Mode = "live" | "demo" | "off";

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg width="17" height="18" viewBox="0 0 24 24" fill="#111" aria-hidden>
      <path d="M16.37 12.6c-.03-2.5 2.04-3.7 2.13-3.76-1.16-1.7-2.97-1.93-3.61-1.96-1.54-.16-3 .9-3.78.9-.78 0-1.98-.88-3.26-.86-1.68.03-3.22.98-4.09 2.48-1.74 3.02-.45 7.5 1.25 9.95.83 1.2 1.82 2.55 3.12 2.5 1.25-.05 1.72-.81 3.24-.81 1.51 0 1.94.81 3.26.78 1.35-.03 2.2-1.22 3.02-2.43.95-1.39 1.34-2.74 1.37-2.81-.03-.01-2.62-1-2.65-3.98ZM13.9 5.3c.69-.84 1.16-2 1.03-3.16-1 .04-2.2.66-2.92 1.5-.64.74-1.2 1.92-1.05 3.05 1.11.09 2.24-.56 2.94-1.39Z" />
    </svg>
  );
}

function FacebookLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path fill="#fff" d="M16.67 15.47 17.2 12h-3.33v-2.25c0-.95.47-1.88 1.96-1.88h1.52V4.92s-1.38-.24-2.7-.24c-2.75 0-4.55 1.67-4.55 4.68V12H6.05v3.47h3.05V24h3.77v-8.53h2.8Z" />
    </svg>
  );
}

type Props = {
  layout?: "stack" | "row";
  onError: (message: string) => void;
  onEnroll: (challengeToken: string) => void;
  /** Account has two-factor on: show the code step. */
  onChallenge?: (challenge: SocialChallenge) => void;
  onSignedIn: (token: string) => void;
  /** Called with false when no provider is available, so the parent can hide its "or" divider. */
  onAvailabilityChange?: (available: boolean) => void;
};

function label(provider: Provider) {
  return provider === "google" ? "Google" : provider === "apple" ? "Apple" : "Facebook";
}

export function SocialSignIn({
  layout = "stack",
  onError,
  onEnroll,
  onChallenge,
  onSignedIn,
  onAvailabilityChange,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  // Buttons stay hidden until we know a provider is really available (no dead buttons).
  const [modes, setModes] = useState<Record<Provider, Mode>>({
    google: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? "live" : "off",
    apple: "off",
    facebook: "off",
  });
  const [ids, setIds] = useState<Record<Provider, string>>({
    google: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
    apple: process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || "",
    facebook: process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || "",
  });
  const [appleRedirect, setAppleRedirect] = useState(process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI || "");
  const [demoProvider, setDemoProvider] = useState<Provider | null>(null);
  const [demoEmail, setDemoEmail] = useState("");
  const [demoError, setDemoError] = useState<string | null>(null);

  const googleClientId = ids.google;
  const appleClientId = ids.apple;
  const facebookAppId = ids.facebook;
  const visibleCount = Object.values(modes).filter((mode) => mode !== "off").length;

  useEffect(() => {
    onAvailabilityChange?.(visibleCount > 0);
  }, [visibleCount, onAvailabilityChange]);

  useEffect(() => {
    // The server says which providers are live and gives their public client ids,
    // so Google/Apple/Facebook only need server environment variables.
    void fetch(`${apiBase}/api/v1/auth/social/config`)
      .then((res) => res.json())
      .then(
        (body: {
          data?: Record<Provider, Mode>;
          clientIds?: Partial<Record<Provider, string>>;
          appleRedirectUri?: string;
        }) => {
          if (body?.data) {
            const googleMode = body.data?.google === "off" ? "off" : "live";
            setModes((prev) => ({
              ...prev,
              google: googleMode === "off" && prev.google === "live" ? "live" : googleMode,
              apple: "off",
              facebook: "off",
            }));
          }
          if (body?.clientIds) {
            const next = body.clientIds;
            setIds((prev) => ({
              google: next.google || prev.google,
              apple: next.apple || prev.apple,
              facebook: next.facebook || prev.facebook,
            }));
          }
          if (body?.appleRedirectUri) setAppleRedirect(body.appleRedirectUri);
        },
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (googleClientId && !document.getElementById("nexlo-gis")) {
      const script = document.createElement("script");
      script.id = "nexlo-gis";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      document.body.appendChild(script);
    }
    if (appleClientId && !document.getElementById("nexlo-apple")) {
      const script = document.createElement("script");
      script.id = "nexlo-apple";
      script.src = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";
      script.async = true;
      document.body.appendChild(script);
    }
    if (facebookAppId && !document.getElementById("nexlo-fb")) {
      const w = window as unknown as { fbAsyncInit?: () => void };
      w.fbAsyncInit = () => {
        const fb = (window as unknown as { FB?: { init: (o: object) => void } }).FB;
        fb?.init({ appId: facebookAppId, cookie: true, xfbml: false, version: "v21.0" });
      };
      const script = document.createElement("script");
      script.id = "nexlo-fb";
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, [googleClientId, appleClientId, facebookAppId]);

  async function finish(path: string, payload: object) {
    const res = await fetch(`${apiBase}${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as SocialStep & { error?: string };
    if (!res.ok) throw new Error(body.error ?? "Social sign-in did not complete.");
    if (body.step === "challenge" && body.challengeToken) {
      if (onChallenge) {
        onChallenge({
          challengeToken: body.challengeToken,
          method: body.method ?? "otp",
          sent: body.sent,
          deliveryError: body.deliveryError,
        });
      } else {
        onError("This account uses two-factor. Sign in with your email and password instead.");
      }
      return;
    }
    if (body.step === "enroll" && body.challengeToken) {
      onEnroll(body.challengeToken);
      return;
    }
    if (body.token) {
      setToken(body.token);
      onSignedIn(body.token);
    }
  }

  async function completeDemo() {
    if (!demoProvider) return;
    const mailErr = emailError(demoEmail);
    if (mailErr) {
      setDemoError(mailErr);
      return;
    }
    setDemoError(null);
    setBusy(label(demoProvider));
    try {
      await finish("/api/v1/auth/social/demo", {
        provider: demoProvider,
        email: demoEmail.trim().toLowerCase(),
        name: demoEmail.trim().split("@")[0],
      });
      setDemoProvider(null);
      setDemoEmail("");
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : apiUnreachableMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function waitForGoogleOauth(timeoutMs = 8000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const g = (
        window as unknown as {
          google?: {
            accounts?: {
              oauth2?: {
                initTokenClient: (o: {
                  client_id: string;
                  scope: string;
                  callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
                  error_callback?: (err: { type?: string; message?: string }) => void;
                }) => { requestAccessToken: () => void };
              };
            };
          };
        }
      ).google;
      if (g?.accounts?.oauth2) return g.accounts.oauth2;
      await new Promise((resolve) => window.setTimeout(resolve, 120));
    }
    return null;
  }

  async function startGoogle() {
    if (modes.google === "off" && !googleClientId) {
      onError("Google sign-in is not set up yet.");
      return;
    }
    if (!googleClientId) {
      onError("Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID on the API.");
      return;
    }
    const oauth2 = await waitForGoogleOauth();
    if (!oauth2) {
      onError("Google is still loading. Try again in a moment.");
      return;
    }

    const origin = window.location.origin;
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finishOnce = (fn: () => void) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        fn();
      };
      const timer = window.setTimeout(() => {
        finishOnce(() => reject(new Error("Google sign-in timed out. Close any Google window and try again.")));
      }, 120000);

      const tokenClient = oauth2.initTokenClient({
        client_id: googleClientId,
        scope: "openid email profile",
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            finishOnce(() =>
              reject(new Error(explainGoogleSignInError(resp.error_description || resp.error || "cancelled", origin))),
            );
            return;
          }
          void finish("/api/v1/auth/google", { accessToken: resp.access_token })
            .then(() => finishOnce(resolve))
            .catch((err) => finishOnce(() => reject(err)));
        },
        error_callback: (err) => {
          finishOnce(() => reject(new Error(explainGoogleSignInError(err, origin))));
        },
      });
      tokenClient.requestAccessToken();
    });
  }

  async function startApple() {
    if (modes.apple === "off") {
      onError("Apple sign-in is turned off.");
      return;
    }
    if (modes.apple === "demo") {
      setDemoProvider("apple");
      setDemoError(null);
      return;
    }
    if (!appleClientId) {
      onError("Apple sign-in is not set up yet.");
      return;
    }
    const apple = (
      window as unknown as {
        AppleID?: {
          auth: {
            init: (o: object) => void;
            signIn: () => Promise<{
              authorization?: { id_token?: string };
              user?: { name?: { firstName?: string; lastName?: string } };
            }>;
          };
        };
      }
    ).AppleID;
    if (!apple?.auth) {
      onError("Apple is still loading. Try again in a moment.");
      return;
    }
    apple.auth.init({
      clientId: appleClientId,
      scope: "name email",
      redirectURI: appleRedirect || window.location.origin,
      usePopup: true,
    });
    const resp = await apple.auth.signIn();
    const idToken = resp.authorization?.id_token;
    if (!idToken) throw new Error("Apple did not return a sign-in token.");
    const name = [resp.user?.name?.firstName, resp.user?.name?.lastName].filter(Boolean).join(" ");
    await finish("/api/v1/auth/apple", { idToken, name });
  }

  async function startFacebook() {
    if (modes.facebook === "off") {
      onError("Facebook sign-in is turned off.");
      return;
    }
    if (modes.facebook === "demo") {
      setDemoProvider("facebook");
      setDemoError(null);
      return;
    }
    if (!facebookAppId) {
      onError("Facebook sign-in is not set up yet.");
      return;
    }
    const fb = (
      window as unknown as {
        FB?: { login: (cb: (r: { authResponse?: { accessToken?: string } }) => void, opts: object) => void };
      }
    ).FB;
    if (!fb?.login) {
      onError("Facebook is still loading. Try again in a moment.");
      return;
    }
    await new Promise<void>((resolve, reject) => {
      fb.login(
        (r) => {
          const token = r.authResponse?.accessToken;
          if (!token) {
            reject(new Error("Facebook sign-in was cancelled."));
            return;
          }
          void finish("/api/v1/auth/facebook", { accessToken: token }).then(() => resolve()).catch(reject);
        },
        { scope: "email,public_profile" },
      );
    });
  }

  async function run(name: string, task: () => Promise<void>) {
    setBusy(name);
    try {
      await task();
    } catch (err) {
      onError(err instanceof Error ? err.message : apiUnreachableMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const buttons = [
    { name: "Google", provider: "google" as const, logo: <GoogleLogo />, onClick: () => void run("Google", startGoogle) },
  ].filter((b) => modes[b.provider] !== "off");

  if (buttons.length === 0 && !demoProvider) return null;

  const rowCols = buttons.length === 1 ? "grid-cols-1" : buttons.length === 2 ? "grid-cols-2" : "grid-cols-3";

  return (
    <>
      {layout === "row" ? (
        <div className={`grid gap-2 ${rowCols}`}>
          {buttons.map((s) => (
            <button
              key={s.name}
              type="button"
              disabled={Boolean(busy)}
              onClick={s.onClick}
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#e3e8f0] text-[13px] font-medium text-[#1a2338] hover:bg-[#f8fafd] disabled:opacity-60"
            >
              {s.logo}
              {busy === s.name ? "…" : s.name}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {buttons.map((s) => (
            <button
              key={s.name}
              type="button"
              disabled={Boolean(busy)}
              onClick={s.onClick}
              className="relative flex h-11 w-full items-center justify-center rounded-full border border-[#dfe5ee] bg-white text-[14.5px] font-medium text-[#1a2338] transition hover:border-[#c3cddd] hover:bg-[#f8fafd] disabled:opacity-60"
            >
              <span className="absolute left-4 flex items-center">{s.logo}</span>
              {busy === s.name ? "Connecting…" : `Continue with ${s.name}`}
            </button>
          ))}
        </div>
      )}

      {demoProvider ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4" role="dialog" aria-modal="true" aria-labelledby="social-demo-title">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h2 id="social-demo-title" className="text-[17px] font-bold text-[#0f1c3f]">
              Continue with {label(demoProvider)}
            </h2>
            <p className="mt-1.5 text-[13px] leading-snug text-[#5b6780]">
              Live {label(demoProvider)} app credentials are not configured on this environment. Enter the email you want to use for this personal account.
            </p>
            <label className="mt-4 block">
              <span className="sr-only">Email</span>
              <input
                type="email"
                autoFocus
                autoComplete="email"
                placeholder="name@example.com"
                value={demoEmail}
                onChange={(e) => {
                  setDemoEmail(e.target.value);
                  setDemoError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void completeDemo();
                  }
                }}
                className="h-11 w-full rounded-xl border border-[#e3e8f0] px-3.5 text-[14px] text-[#0f1c3f] outline-none focus:border-[#3665f3]"
              />
            </label>
            {demoError ? (
              <p role="alert" className="mt-2 text-[12.5px] text-red-600">
                {demoError}
              </p>
            ) : null}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setDemoProvider(null);
                  setDemoEmail("");
                  setDemoError(null);
                }}
                className="h-10 flex-1 rounded-full border border-[#dfe5ee] text-[13.5px] font-semibold text-[#3a4458]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void completeDemo()}
                className="h-10 flex-1 rounded-full bg-[#3665f3] text-[13.5px] font-semibold text-white disabled:opacity-60"
              >
                {busy ? "Signing in…" : "Continue"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
