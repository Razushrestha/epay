export const BLOCKED_ACCOUNT_STATUSES = new Set([
  "restricted",
  "suspended",
  "inactive",
  "blacklisted",
  "under_review",
]);

export const ACCOUNT_STATUSES = [
  "pending",
  "active",
  "restricted",
  "suspended",
  "inactive",
  "blacklisted",
  "under_review",
];

export function isBlockedAccountStatus(status) {
  return BLOCKED_ACCOUNT_STATUSES.has(String(status || "").toLowerCase());
}

export function standingKind(action) {
  if (action === "warn") return "Warning";
  if (action === "restrict" || action === "under_review") return "Under review";
  if (action === "suspend" || action === "inactive") return "Inactive";
  if (action === "blacklist") return "Blacklist";
  return null;
}

export function statusForAction(action) {
  if (action === "restore") return "active";
  if (action === "suspend" || action === "inactive") return "inactive";
  if (action === "restrict" || action === "under_review") return "under_review";
  if (action === "blacklist") return "blacklisted";
  return "active";
}
