"use client";

import Link from "next/link";
import { Fragment, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { accountApi } from "@/lib/account-api";
import { Empty, StatusPill, when } from "@/components/admin/admin-ui";
import { SavedViewsBar } from "@/components/admin/SavedViewsBar";

type Person = {
  public_id: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  status: string;
  seller_level: string;
  is_seller: boolean;
  is_staff: boolean;
  created_at: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country: string | null;
  city?: string | null;
  region?: string | null;
  line1?: string | null;
  address_country?: string | null;
  location?: string | null;
};

function personLocation(person: Person) {
  return person.location || person.country || "Not provided";
}

function personPhone(person: Person) {
  return person.phone?.trim() || "Not provided";
}

type StatusFilter = "all" | "active" | "pending" | "restricted" | "suspended";
type RoleFilter = "all" | "staff" | "seller" | "buyer";

function personName(person: Person) {
  return (
    person.display_name ||
    [person.first_name, person.last_name].filter(Boolean).join(" ") ||
    person.email ||
    person.phone ||
    person.public_id
  );
}

function UsersBoard() {
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || "");
  const [people, setPeople] = useState<Person[]>([]);
  const [reason, setReason] = useState("Policy review");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState(params.get("new") === "1");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "", staff: false, seller: false });

  async function load(q = query) {
    const body = await accountApi<{ data: Person[] }>(`/api/v1/admin/users?q=${encodeURIComponent(q)}`);
    setPeople(body.data);
  }

  useEffect(() => {
    const q = params.get("q");
    if (q != null && q !== "") setQuery(q);
  }, [params]);

  useEffect(() => {
    accountApi<{ user: { id?: string } }>("/api/v1/account")
      .then((body) => setSelfId(body.user?.id || null))
      .catch(() => setSelfId(null));
  }, []);

  useEffect(() => {
    load(query).catch((err) => {
      const message = err instanceof Error ? err.message : "Could not load users";
      setError(
        /staff only/i.test(message)
          ? "This session is not staff. Open /admin/login and sign in with the admin email, then return to Users."
          : message,
      );
    });
  }, [query]);

  const filtered = useMemo(() => {
    return people.filter((person) => {
      if (statusFilter !== "all" && person.status !== statusFilter) return false;
      if (roleFilter === "staff" && !person.is_staff) return false;
      if (roleFilter === "seller" && !person.is_seller) return false;
      if (roleFilter === "buyer" && (person.is_staff || person.is_seller)) return false;
      return true;
    });
  }, [people, statusFilter, roleFilter]);

  async function act(
    person: Person,
    action: "warn" | "restrict" | "suspend" | "restore" | "inactive" | "under_review" | "blacklist",
  ) {
    setError(null);
    if (selfId && person.public_id === selfId) {
      setError(
        action === "blacklist"
          ? "You cannot blacklist your own account."
          : "You cannot apply this standing action to your own account.",
      );
      return;
    }
    if (action === "blacklist" && person.is_staff) {
      setError("You cannot blacklist a staff account.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Enter a reason before applying a standing action.");
      return;
    }
    setBusy(true);
    try {
      const body = await accountApi<{ data: { kind: string } }>("/api/v1/admin/actions", {
        method: "POST",
        body: JSON.stringify({
          userId: person.public_id,
          action,
          reason: reason.trim(),
          until: action === "restrict" || action === "under_review" ? new Date(Date.now() + 7 * 86400000).toISOString() : null,
        }),
      });
      setNotice(`${body.data.kind} applied to ${personName(person)}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply action");
    } finally {
      setBusy(false);
    }
  }

  async function toggleStaff(person: Person) {
    if (selfId && person.public_id === selfId) {
      setError("You cannot remove staff access from your own account.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await accountApi(`/api/v1/admin/users/${person.public_id}`, {
        method: "PATCH",
        body: JSON.stringify({ staff: !person.is_staff }),
      });
      setNotice(person.is_staff ? "Staff access removed." : "Staff access granted (support role by default).");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update staff flag");
    } finally {
      setBusy(false);
    }
  }

  const counts = {
    all: people.length,
    active: people.filter((p) => p.status === "active").length,
    pending: people.filter((p) => p.status === "pending").length,
    restricted: people.filter((p) => p.status === "restricted").length,
    suspended: people.filter((p) => p.status === "suspended").length,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold text-[#0f1c3f]">Users</h1>
          <p className="text-[14px] text-[#6b7587]">Search, filter, and resolve standing without leaving this page.</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="nexlo-btn nexlo-btn-blue">
          Add New User
        </button>
      </div>
      {error ? <p className="nexlo-alert nexlo-alert-error">{error}</p> : null}
      {notice ? <p className="nexlo-alert nexlo-alert-info">{notice}</p> : null}

      <SavedViewsBar
        desk="users"
        role="staff"
        current={{ query, status: statusFilter === "all" ? "" : statusFilter }}
        onApply={(view) => {
          setQuery(view.query || "");
          setStatusFilter((view.status as StatusFilter) || "all");
        }}
      />

      {open ? (
        <form
          className="grid gap-3 nexlo-card p-5 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const body = await accountApi<{ data: { temporaryPassword?: string } }>("/api/v1/admin/users", {
                method: "POST",
                body: JSON.stringify(form),
              });
              setNotice(
                body.data.temporaryPassword
                  ? `User created. Temporary password: ${body.data.temporaryPassword}`
                  : "User created.",
              );
              setForm({ firstName: "", lastName: "", email: "", password: "", staff: false, seller: false });
              setOpen(false);
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not create user");
            }
          }}
        >
          <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="First name" className="nexlo-field" />
          <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="Last name" className="nexlo-field" />
          <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" type="email" required className="nexlo-field" />
          <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Password (optional)" className="nexlo-field" />
          <label className="flex items-center gap-2 text-[13px] text-[#3a4a66]">
            <input type="checkbox" checked={form.staff} onChange={(e) => setForm({ ...form, staff: e.target.checked })} /> Staff
          </label>
          <label className="flex items-center gap-2 text-[13px] text-[#3a4a66]">
            <input type="checkbox" checked={form.seller} onChange={(e) => setForm({ ...form, seller: e.target.checked })} /> Seller
          </label>
          <button className="nexlo-btn sm:col-span-2">Create user</button>
        </form>
      ) : null}

      <section className="nexlo-card p-5">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            load().catch((err) => setError(err instanceof Error ? err.message : "Could not load users"));
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, phone, or ID"
            className="nexlo-field min-w-[220px] flex-1"
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Restriction reason"
            placeholder="Action reason"
            required
            className="nexlo-field min-w-[180px]"
          />
          <button className="nexlo-btn-ghost h-10 px-4">Search</button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["active", "Active"],
              ["pending", "Pending"],
              ["restricted", "Restricted"],
              ["suspended", "Suspended"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                statusFilter === id ? "bg-[#3665f3] text-white" : "bg-[#f4f8fd] text-[#5b6780]"
              }`}
            >
              {label}
              <span className="ml-1 opacity-80">{counts[id]}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              ["all", "Any role"],
              ["staff", "Staff"],
              ["seller", "Sellers"],
              ["buyer", "Buyers"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRoleFilter(id)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                roleFilter === id ? "bg-[#0f1c3f] text-white" : "bg-[#f4f8fd] text-[#5b6780]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <table className="w-full table-fixed text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-[#eef2f7] text-[11px] font-semibold tracking-[0.06em] text-[#8a94a6]">
                <th className="w-[20%] py-3 pr-3">Member</th>
                <th className="w-[22%] py-3 pr-3">User ID</th>
                <th className="w-[14%] py-3 pr-3">Mobile</th>
                <th className="w-[18%] py-3 pr-3">Location</th>
                <th className="w-[9%] py-3 pr-3">Role</th>
                <th className="w-[9%] py-3 pr-3">Status</th>
                <th className="w-[8%] py-3">Joined</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((person) => {
                const openRow = selectedId === person.public_id;
                const isSelf = Boolean(selfId && person.public_id === selfId);
                return (
                  <Fragment key={person.public_id}>
                    <tr
                      className={`cursor-pointer border-b border-[#f3f6fa] ${openRow ? "bg-[#eef4ff]" : "hover:bg-[#f8fbff]"}`}
                      onClick={() => setSelectedId(openRow ? null : person.public_id)}
                    >
                      <td className="align-top py-3 pr-3">
                        <p className="break-words font-semibold text-[#0f1c3f]">{personName(person)}</p>
                        <p className="break-words text-[12px] text-[#8a94a6]">
                          {person.email}
                          {person.username ? ` · @${person.username}` : ""}
                        </p>
                      </td>
                      <td className="align-top break-all py-3 pr-3 font-mono text-[11px] leading-5 text-[#3a4a66]">
                        {person.public_id}
                      </td>
                      <td className="align-top break-words py-3 pr-3 text-[#0f1c3f]">{personPhone(person)}</td>
                      <td className="align-top break-words py-3 pr-3 text-[#0f1c3f]">{personLocation(person)}</td>
                      <td className="align-top py-3 pr-3 text-[#5b6780]">
                        {person.is_staff ? "Staff" : person.is_seller ? "Seller" : "Buyer"}
                        <span className="block text-[12px] capitalize">{person.seller_level.replace("_", " ")}</span>
                      </td>
                      <td className="align-top py-3 pr-3">
                        <StatusPill status={person.status} />
                      </td>
                      <td className="align-top py-3 text-[#6b7587]">{when(person.created_at)}</td>
                    </tr>
                    {openRow ? (
                      <tr className="bg-[#f8fbff]">
                        <td colSpan={7} className="border-b border-[#eef2f7] px-1 py-3">
                          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8a94a6]">Standing</p>
                          {isSelf ? (
                            <p className="mt-1 text-[12.5px] text-[#6b7587]">This is your account. You cannot blacklist, restrict, or remove staff from yourself.</p>
                          ) : (
                            <p className="mt-1 text-[12.5px] text-[#6b7587]">Uses the reason field above. Required for every action.</p>
                          )}
                          <div className="mt-2 flex flex-wrap gap-2">
                            {isSelf ? null : (
                              <>
                                <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={() => act(person, "warn")}>
                                  Warn
                                </button>
                                <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={() => act(person, "restrict")}>
                                  Restrict 7d
                                </button>
                                <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px] text-[#e5484d]" onClick={() => act(person, "suspend")}>
                                  Suspend
                                </button>
                                <button type="button" disabled={busy} className="nexlo-btn nexlo-btn-blue h-9 px-3 text-[13px]" onClick={() => act(person, "restore")}>
                                  Restore
                                </button>
                                <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={() => act(person, "under_review")}>
                                  Under review
                                </button>
                                <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={() => act(person, "inactive")}>
                                  Inactive
                                </button>
                                {person.is_staff ? null : (
                                  <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={() => act(person, "blacklist")}>
                                    Blacklist
                                  </button>
                                )}
                                <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={() => toggleStaff(person)}>
                                  {person.is_staff ? "Remove staff" : "Make staff"}
                                </button>
                              </>
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                            <Link href="/admin/kyc" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
                              KYC queue
                            </Link>
                            <Link href="/admin/orders" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
                              Orders
                            </Link>
                            <Link href="/admin/trust" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
                              Trust
                            </Link>
                            <Link href="/admin/appeals" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
                              Appeals
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {!filtered.length ? <Empty title="No members found" sub="Try another search or clear filters." /> : null}
        </div>
      </section>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<p className="text-[14px] text-[#8a94a6]">Loading users…</p>}>
      <UsersBoard />
    </Suspense>
  );
}
