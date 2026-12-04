import { sendSms } from "./sms.mjs";

const SUBJECTS = {
  verify: "Your MeroAuction verification code",
  login_2fa: "Your MeroAuction sign-in code",
  reset: "Your MeroAuction password reset code",
  enroll_2fa: "Your MeroAuction security code",
  change_phone: "Confirm your MeroAuction phone-number change",
  change_email: "Confirm your MeroAuction email change",
};

const SEND_TIMEOUT_MS = 10000;
const RESEND_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "MeroAuction <support@meroauction.com>";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function maskDestination(value, channel = "email") {
  const v = String(value || "").trim();
  if (!v) return channel === "phone" ? "your phone" : "your email";
  if (channel === "phone") {
    const digits = v.replace(/\D/g, "");
    if (digits.length < 4) return "your phone";
    return `${digits.slice(0, 2)}••••${digits.slice(-2)}`;
  }
  const at = v.indexOf("@");
  if (at < 1) return "your email";
  return `${v.slice(0, 1)}•••@${v.slice(at + 1)}`;
}

export function resendConfigured() {
  return Boolean(String(process.env.RESEND_API_KEY || "").trim());
}

function fromAddress() {
  const from = String(process.env.EMAIL_FROM || "").trim();
  if (from) return from;
  console.warn("[mail] EMAIL_FROM is not set; defaulting to", DEFAULT_FROM);
  return DEFAULT_FROM;
}

export function classifyResendError(err) {
  const message = String(err?.message || err || "");
  const status = Number(err?.status || 0);
  const lower = message.toLowerCase();
  if (err?.name === "AbortError" || lower.includes("abort") || lower.includes("timeout")) {
    return { retryable: true, userMessage: "The email provider timed out. Tap Resend." };
  }
  if (status === 401) {
    return { retryable: false, userMessage: "Email delivery is not set up correctly. Please contact support." };
  }
  if (status === 403 || lower.includes("domain is not verified") || lower.includes("testing emails")) {
    return {
      retryable: false,
      userMessage: "We could not deliver to this email right now. Please try again later or contact support.",
    };
  }
  if (status === 400 || status === 422) {
    return { retryable: false, userMessage: "That email address could not be used. Check it, then tap Resend." };
  }
  if (status === 429 || status >= 500) {
    return { retryable: true, userMessage: "The email provider is busy. Tap Resend." };
  }
  return { retryable: !status || status >= 500, userMessage: "We could not send the code. Tap Resend." };
}

async function postResend({ from, to, subject, text, html, tag }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${String(process.env.RESEND_API_KEY).trim()}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        ...(html ? { html } : {}),
        ...(tag ? { tags: [{ name: "purpose", value: tag }] } : {}),
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `Resend ${res.status}`);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function codeDigitRow(code) {
  const digits = String(code).replace(/\D/g, "").split("");
  const cells = digits
    .map(
      (digit) =>
        `<td style="width:40px;height:48px;border:1px solid #e5eaf2;border-radius:10px;background:#ffffff;font-family:Arial,sans-serif;font-size:22px;font-weight:800;color:#0f1c3f;text-align:center;vertical-align:middle">${escapeHtml(digit)}</td>`,
    )
    .join('<td style="width:8px;font-size:0;line-height:0">&nbsp;</td>');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0"><tr>${cells}</tr></table>`;
}

function codeEmailHtml(code, purpose, resetUrl, detail) {
  const label = SUBJECTS[purpose] ?? "Your MeroAuction code";
  const safeCode = escapeHtml(String(code).replace(/\s/g, ""));
  const intro = detail
    || (resetUrl
      ? "Open the button below to choose a new password. The link expires in 30 minutes."
      : "Use this code within 10 minutes. If you requested another code, use the latest one.");
  const link = resetUrl
    ? `<p style="margin:0 0 16px"><a href="${resetUrl}" style="display:inline-block;background:#3665f3;color:#fff;text-decoration:none;padding:12px 18px;border-radius:999px;font-weight:700">Reset your password</a></p>
  <p style="font-size:12px;color:#6b7587;margin:0 0 16px">Or paste this link: ${resetUrl}</p>`
    : "";
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;color:#0f1c3f">
  <p style="font-size:16px;font-weight:700;margin:0 0 12px">${label}</p>
  <p style="font-size:13px;color:#6b7587;margin:0 0 16px">${intro}</p>
  ${link}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    <tr>
      <td style="background:#f4f7fb;border:1px solid #e8eef6;border-radius:16px;padding:18px 20px">
        <p style="margin:0 0 12px;font-size:12px;font-weight:600;color:#6b7587">Code requested</p>
        ${codeDigitRow(code)}
        <p style="margin:14px 0 10px;font-size:28px;font-weight:800;letter-spacing:0;color:#0f1c3f;-webkit-user-select:all;user-select:all">${safeCode}</p>
        <p style="margin:0;font-size:12px;color:#8a94a6">Tap the code to select it, then copy. Gmail may also show a Copy code button above this email.</p>
      </td>
    </tr>
  </table>
  <p style="font-size:12px;color:#8a94a6;margin:16px 0 0">If you did not request this, you can ignore the email.</p>
  <p style="font-size:11px;color:#b0b8c6;margin:12px 0 0">@meroauction.com #${safeCode}</p>
</div>`;
}

export async function sendCodeEmail({ to, code, purpose = "verify", resetUrl, detail }) {
  const destination = String(to || "").trim().toLowerCase();
  const masked = maskDestination(destination, "email");
  if (!resendConfigured() || !destination) {
    console.warn(
      "[mail] Resend is not configured; skipping email to",
      destination || to,
      resendConfigured() ? "" : "(missing RESEND_API_KEY)",
    );
    return {
      sent: false,
      skipped: true,
      masked,
      userMessage: "Email delivery is not configured. Tap Resend, or use the on-screen code if one is shown.",
    };
  }

  const plainCode = String(code).replace(/\s/g, "");
  const intro = detail
    ? `${detail}\n\nYour MeroAuction code is ${plainCode}. It expires in 10 minutes.\n\n@meroauction.com #${plainCode}`
    : `Your MeroAuction code is ${plainCode}. It expires in 10 minutes. If you requested another code, use the latest one.\n\n@meroauction.com #${plainCode}`;
  const fields = {
    from: fromAddress(),
    to: destination,
    subject: SUBJECTS[purpose] ?? "Your MeroAuction code",
    text: resetUrl
      ? `Reset your MeroAuction password: ${resetUrl}\nThis link expires in 30 minutes. You can also use code ${code}.`
      : intro,
    html: codeEmailHtml(code, purpose, resetUrl, detail),
    tag: String(purpose).replace(/[^A-Za-z0-9_-]/g, "_"),
  };

  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const data = await postResend(fields);
      console.log("[mail] sent", purpose, "to", destination, "via resend", data?.id ?? "");
      return { sent: true, skipped: false, id: data?.id, masked };
    } catch (err) {
      lastError = err;
      const classified = classifyResendError(err);
      console.error("[mail] resend failed", purpose, destination, err?.status, err?.message || err);
      if (!classified.retryable) return { sent: false, skipped: false, masked, ...classified };
      if (attempt === 0) await wait(600);
    }
  }
  return { sent: false, skipped: false, masked, ...classifyResendError(lastError) };
}

export function noticeEmailHtml({ title, description, href, iconUrl }) {
  const safeTitle = escapeHtml(title || "MeroAuction update");
  const safeBody = escapeHtml(description || "");
  const mark = iconUrl || "https://meroauction.com/meroauction-mark.png";
  const button = href
    ? `<p style="margin:20px 0 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#3665f3;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:999px;font-weight:700;font-size:14px">Open details</a></p>`
    : "";
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0f1c3f">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr>
    <td style="width:44px;height:44px;border-radius:12px;background:#eef3ff;text-align:center;vertical-align:middle">
      <img src="${escapeHtml(mark)}" alt="MeroAuction" width="28" height="28" style="display:block;margin:8px auto;border:0" />
    </td>
    <td style="padding-left:12px;font-size:13px;font-weight:700;color:#3665f3">MeroAuction</td>
  </tr></table>
  <h1 style="font-size:20px;line-height:1.3;margin:0 0 8px">${safeTitle}</h1>
  <p style="font-size:15px;line-height:1.5;color:#5b6780;margin:0">${safeBody}</p>
  ${button}
  <p style="font-size:12px;color:#8a94a6;margin:24px 0 0">This is a transactional notice from MeroAuction. You can change email alerts in Account preferences.</p>
</div>`;
}

export async function sendTransactional({ to, subject, text, html }) {
  const destination = String(to || "").trim();
  if (!resendConfigured() || !destination) {
    console.warn("[mail] skip transactional to", destination || to, subject);
    return { skipped: true, sent: false };
  }
  try {
    const data = await postResend({ from: fromAddress(), to: destination, subject, text, html, tag: "transactional" });
    return { skipped: false, sent: true, id: data?.id };
  } catch (err) {
    console.error("[mail] transactional failed", err?.message || err);
    return { skipped: true, sent: false, error: err?.message };
  }
}

export async function deliverCode(channel, destination, code, purpose, extras = {}) {
  const dest = String(destination || "").trim();
  if (!dest) {
    return { sent: false, skipped: true, userMessage: "No email or phone to send a code to." };
  }
  if (channel === "phone") {
    const text = `Your MeroAuction code is ${code}. It expires in 10 minutes.`;
    const sms = await sendSms(dest, text);
    if (sms.skipped) {
      console.warn("[mail] SMS skipped for", maskDestination(dest, "phone"));
      return {
        sent: false,
        skipped: true,
        masked: maskDestination(dest, "phone"),
        userMessage: "We could not send an SMS right now. Tap Resend, or register with email.",
      };
    }
    if (sms.status && Number(sms.status) >= 400) {
      return {
        sent: false,
        skipped: false,
        masked: maskDestination(dest, "phone"),
        userMessage: "SMS delivery failed. Tap Resend.",
      };
    }
    return { sent: true, skipped: false, masked: maskDestination(dest, "phone") };
  }
  return sendCodeEmail({
    to: dest,
    code,
    purpose,
    resetUrl: extras.resetUrl,
    detail: extras.detail,
  });
}
