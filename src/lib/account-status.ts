/** Account standing tags. Each state has its own color so staff can scan a list quickly. */

export const ACCOUNT_STATUS_KEYS = [
  "active",
  "inactive",
  "blacklisted",
  "pending",
  "under_review",
] as const;

export type AccountStatusKey = (typeof ACCOUNT_STATUS_KEYS)[number];

type Tag = {
  key: AccountStatusKey;
  label: string;
  className: string;
  avatarClass: string;
};

const TAGS: Record<AccountStatusKey, Tag> = {
  active: {
    key: "active",
    label: "Active",
    className: "bg-[#e7f8ee] text-[#087443] ring-1 ring-[#b7ebc8]",
    avatarClass: "bg-[#e7f8ee] text-[#087443] ring-2 ring-[#087443]/35",
  },
  inactive: {
    key: "inactive",
    label: "Inactive",
    className: "bg-[#eef2f6] text-[#475569] ring-1 ring-[#d0d7e0]",
    avatarClass: "bg-[#eef2f6] text-[#475569] ring-2 ring-[#64748b]/40",
  },
  blacklisted: {
    key: "blacklisted",
    label: "Blacklist",
    className: "bg-[#1f2937] text-white ring-1 ring-[#111827]",
    avatarClass: "bg-[#1f2937] text-white ring-2 ring-[#111827]",
  },
  pending: {
    key: "pending",
    label: "Pending",
    className: "bg-[#fff4d6] text-[#9a6700] ring-1 ring-[#f0d48a]",
    avatarClass: "bg-[#fff4d6] text-[#9a6700] ring-2 ring-[#9a6700]/40",
  },
  under_review: {
    key: "under_review",
    label: "Under review",
    className: "bg-[#f3e8ff] text-[#6d28d9] ring-1 ring-[#d8b4fe]",
    avatarClass: "bg-[#f3e8ff] text-[#6d28d9] ring-2 ring-[#6d28d9]/40",
  },
};

const ALIASES: Record<string, AccountStatusKey> = {
  active: "active",
  pending: "pending",
  inactive: "inactive",
  non_active: "inactive",
  "non-active": "inactive",
  "non active": "inactive",
  suspended: "inactive",
  suspension: "inactive",
  blacklist: "blacklisted",
  blacklisted: "blacklisted",
  restricted: "under_review",
  under_review: "under_review",
  "under review": "under_review",
  review: "under_review",
};

export function normalizeAccountStatus(status: string | null | undefined): AccountStatusKey | null {
  const raw = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (!raw) return null;
  const compact = raw.replace(/ /g, "_");
  return ALIASES[raw] || ALIASES[compact] || null;
}

export function accountStatusTag(status: string | null | undefined): Tag | null {
  const key = normalizeAccountStatus(status);
  return key ? TAGS[key] : null;
}

export function accountStatusLabel(status: string | null | undefined) {
  return accountStatusTag(status)?.label || String(status || "").replace(/_/g, " ");
}

export function accountStatusClass(status: string | null | undefined) {
  return accountStatusTag(status)?.className || "";
}

export function accountAvatarClass(status: string | null | undefined) {
  return accountStatusTag(status)?.avatarClass || "bg-[#dbe7ff] text-[#3665f3] ring-2 ring-[#3665f3]/25";
}

export function matchesAccountStatusFilter(status: string, filter: string) {
  if (!filter || filter === "all") return true;
  const key = normalizeAccountStatus(status);
  const want = normalizeAccountStatus(filter);
  return Boolean(key && want && key === want);
}
