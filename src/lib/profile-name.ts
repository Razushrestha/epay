/** Prefer the first/last fields the user typed. Do not let a leftover display name overwrite them. */
export function profileNamePayload(form: { firstName?: string; lastName?: string; fullName?: string }) {
  const firstName = String(form.firstName ?? "").trim();
  const lastName = String(form.lastName ?? "").trim();
  if (firstName || lastName) return { firstName, lastName };
  const parts = String(form.fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1) ?? "" };
}
