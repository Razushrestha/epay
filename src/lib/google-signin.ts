/** Human-readable Google GIS / OAuth errors, especially origin_mismatch. */

export function googleOriginHint(origin = "") {
  const site = origin.replace(/\/$/, "") || "this page's origin";
  return `In Google Cloud Console → APIs & Services → Credentials → the OAuth 2.0 Web client used as GOOGLE_CLIENT_ID, add Authorized JavaScript origins (no trailing slash): ${site} and https://meroauction.com. Save, wait a few minutes, then try again.`;
}

export function explainGoogleSignInError(err: unknown, origin = "") {
  const type = err && typeof err === "object" && "type" in err ? String((err as { type?: string }).type || "") : "";
  const raw =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && "message" in err
        ? String((err as { message?: string }).message || "")
        : String(err ?? "");
  const blob = `${raw} ${type}`.toLowerCase();
  const hint = googleOriginHint(origin);

  if (
    blob.includes("origin_mismatch") ||
    blob.includes("origin mismatch") ||
    blob.includes("access blocked") ||
    blob.includes("idpiframe_initialization_failed") ||
    blob.includes("the given origin is not allowed")
  ) {
    return `Google blocked this site (origin_mismatch). ${hint}`;
  }
  if (type === "popup_failed_to_open" || blob.includes("popup_failed_to_open")) {
    return "Google could not open the sign-in window. Allow pop-ups for this site and try again.";
  }
  if (type === "popup_closed" || blob.includes("popup_closed") || /cancelled|canceled|access_denied/.test(blob)) {
    return `Google sign-in was cancelled. If you saw Access blocked / origin_mismatch, ${hint}`;
  }
  return raw || "Google sign-in did not finish.";
}
