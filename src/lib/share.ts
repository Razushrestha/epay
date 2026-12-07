export async function shareOrCopyLink(options: { title: string; text?: string; url?: string }) {
  const url = options.url || window.location.href;
  const title = options.title;
  const text = options.text || title;

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared" as const;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled" as const;
    }
  }

  await copyText(url);
  return "copied" as const;
}

async function copyText(value: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
  } catch {
    // Use the fallback below when the Clipboard API is blocked.
  }

  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "-9999px";
  document.body.appendChild(field);
  field.focus();
  field.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(field);
  if (!ok) throw new Error("Could not copy link");
}
