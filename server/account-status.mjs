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

export const PUNITIVE_ACCOUNT_ACTIONS = new Set([
  "warn",
  "restrict",
  "suspend",
  "inactive",
  "under_review",
  "blacklist",
]);

export function sameAccount(actor, target) {
  if (!actor || !target) return false;
  if (actor.id != null && target.id != null && String(actor.id) === String(target.id)) return true;
  const a = String(actor.public_id || "").toLowerCase();
  const b = String(target.public_id || "").toLowerCase();
  return Boolean(a && b && a === b);
}

export function isStaffLike(user) {
  if (!user) return false;
  const flag = user.is_staff;
  if (flag === true || flag === "t" || flag === "true" || flag === 1 || flag === "1") return true;
  return String(user.staff_role || "").trim() === "super_admin";
}

export function standingActionError(action, actor, target) {
  if (!PUNITIVE_ACCOUNT_ACTIONS.has(action)) return null;
  if (sameAccount(actor, target)) {
    return action === "blacklist"
      ? "You cannot blacklist your own account."
      : "You cannot apply this standing action to your own account.";
  }
  if (action === "blacklist" && isStaffLike(target)) {
    return "You cannot blacklist a staff account.";
  }
  return null;
}
