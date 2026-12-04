"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { accountApi } from "@/lib/account-api";
import { Empty, money, StatusPill, when } from "@/components/admin/admin-ui";
import { SavedViewsBar } from "@/components/admin/SavedViewsBar";

type Listing = {
  id: number;
  title: string;
  price: number | null;
  status: string;
  moderation_status: string;
  moderation_reason?: string | null;
  format: string;
  quantity: number;
  is_featured: boolean;
  view_count: number;
  created_at: string;
  seller: string;
  seller_id?: string;
  category: string | null;
  photo_url: string | null;
  thumbnail_url: string | null;
  auction_ends_at?: string | null;
  auction_current_price?: number | null;
  auction_bid_count?: number | null;
};

const STATUS_CHIPS = ["", "active", "pending", "suspended", "ended", "removed"] as const;

function ProductsBoard() {
  const params = useSearchParams();
  const [rows, setRows] = useState<Listing[]>([]);
  const [query, setQuery] = useState(params.get("q") || "");
  const [status, setStatus] = useState("");
  const [checked, setChecked] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [menuId, setMenuId] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  async function load(q = query) {
    const body = await accountApi<{ data: Listing[]; total?: number }>(
      `/api/v1/admin/listings?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`,
    );
    setRows(body.data);
    setTotal(body.total ?? body.data.length);
  }

  useEffect(() => {
    const q = params.get("q");
    if (q != null && q !== "") setQuery(q);
  }, [params]);

  useEffect(() => {
    load(query).catch((err) => setError(err instanceof Error ? err.message : "Could not load products"));
  }, [status, query]);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuId(null);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuId]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: rows.length };
    for (const s of STATUS_CHIPS) {
      if (!s) continue;
      map[s] = rows.filter((r) => r.status === s || r.moderation_status === s).length;
    }
    return map;
  }, [rows]);

  function toggleChecked(id: number) {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function patch(id: number, body: Record<string, unknown>, okMsg?: string) {
    setError(null);
    if (
      (body.moderationStatus === "rejected" || body.moderationStatus === "flagged" || body.forceEndAuction) &&
      reason.trim().length < 3
    ) {
      setError("Add a reason (min 3 characters) before reject, flag, or force-end.");
      return;
    }
    setBusy(true);
    try {
      const payload = { ...body };
      if (reason.trim()) payload.reason = reason.trim();
      await accountApi(`/api/v1/admin/listings/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      setNotice(okMsg || "Listing updated.");
      setReason("");
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update listing");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function unpublishListing(id: number) {
    setError(null);
    setBusy(true);
    try {
      await accountApi(`/api/v1/admin/listings/${id}/unpublish`, {
        method: "POST",
        body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setNotice("Listing unpublished.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unpublish listing");
    } finally {
      setBusy(false);
    }
  }

  async function deleteListing(id: number, title: string) {
    if (!window.confirm(`Delete "${title}" permanently? Listings that already have orders cannot be deleted. Unpublish those instead.`)) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await accountApi(`/api/v1/admin/listings/${id}`, { method: "DELETE" });
      setNotice("Listing deleted.");
      setChecked((prev) => prev.filter((x) => x !== id));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete listing");
    } finally {
      setBusy(false);
    }
  }

  async function bulkUnpublish() {
    if (!checked.length) return;
    setError(null);
    if (reason.trim().length < 3) {
      setError("Add a reason before bulk unpublishing.");
      return;
    }
    setBusy(true);
    try {
      let ok = 0;
      for (const id of checked) {
        await accountApi(`/api/v1/admin/listings/${id}/unpublish`, {
          method: "POST",
          body: JSON.stringify({ reason: reason.trim() }),
        });
        ok += 1;
      }
      setNotice(`Unpublished ${ok} listing${ok === 1 ? "" : "s"}.`);
      setChecked([]);
      setReason("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk unpublish failed");
    } finally {
      setBusy(false);
    }
  }

  async function bulkDelete() {
    if (!checked.length) return;
    if (!window.confirm(`Permanently delete ${checked.length} listing${checked.length === 1 ? "" : "s"}? Items on orders will be skipped.`)) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      let ok = 0;
      let skipped = 0;
      for (const id of checked) {
        try {
          await accountApi(`/api/v1/admin/listings/${id}`, { method: "DELETE" });
          ok += 1;
        } catch {
          skipped += 1;
        }
      }
      setNotice(
        skipped
          ? `Deleted ${ok}. ${skipped} could not be deleted (usually because they are on an order). Unpublish those instead.`
          : `Deleted ${ok} listing${ok === 1 ? "" : "s"}.`,
      );
      setChecked([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold text-[#0f1c3f]">Products</h1>
          <p className="text-[14px] text-[#6b7587]">
            Moderate listings, feature items, force-end auctions, and manage the live catalog.
            {total ? ` · ${total} matching` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/moderation" className="nexlo-btn-ghost h-10 px-4 leading-10">
            Moderation
          </Link>
          <Link href="/admin/catalog" className="nexlo-btn-ghost h-10 px-4 leading-10">
            Catalog
          </Link>
          <Link href="/sell/create" className="nexlo-btn nexlo-btn-blue">
            Add Product
          </Link>
        </div>
      </div>
      {error ? <p className="nexlo-alert nexlo-alert-error">{error}</p> : null}
      {notice ? <p className="nexlo-alert nexlo-alert-info">{notice}</p> : null}

      <SavedViewsBar
        desk="products"
        role="staff"
        current={{ query, status }}
        onApply={(view) => {
          setQuery(view.query || "");
          setStatus(view.status || "");
        }}
      />

      <section className="nexlo-card p-5">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              load().catch((err) => setError(err instanceof Error ? err.message : "Could not load products"));
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or seller"
              className="nexlo-field min-w-[220px] flex-1"
            />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="nexlo-field w-auto">
              <option value="">All statuses</option>
              {["draft", "active", "sold", "ended", "removed", "suspended", "pending", "approved", "rejected"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button className="nexlo-btn-ghost h-10 px-4">Filter</button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            {STATUS_CHIPS.map((s) => (
              <button
                key={s || "all"}
                type="button"
                onClick={() => setStatus(s)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                  status === s ? "bg-[#3665f3] text-white" : "bg-[#f4f8fd] text-[#5b6780]"
                }`}
              >
                {s || "All"} {s ? counts[s] || 0 : counts.all}
              </button>
            ))}
          </div>

          <label className="mt-3 block max-w-xl">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-[#8a94a6]">Staff reason</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Required for reject or force-end"
              className="nexlo-field mt-1"
            />
          </label>

          {checked.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#fff6e5] px-3 py-2">
              <span className="text-[13px] font-semibold text-[#b45309]">{checked.length} selected</span>
              <button type="button" disabled={busy} className="nexlo-btn-ghost h-9 px-3 text-[13px]" onClick={bulkUnpublish}>
                Unpublish
              </button>
              <button
                type="button"
                disabled={busy}
                className="h-9 rounded-full bg-[#e5484d] px-3 text-[13px] font-semibold text-white disabled:opacity-60"
                onClick={bulkDelete}
              >
                Delete
              </button>
              <button type="button" className="text-[12px] font-semibold text-[#6b7587]" onClick={() => setChecked([])}>
                Clear
              </button>
            </div>
          ) : null}

          <div className="mt-4">
            <table className="w-full table-fixed text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-[#eef2f7] text-[11px] font-semibold tracking-[0.06em] text-[#8a94a6]">
                  <th className="w-10 py-3 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all visible"
                      checked={rows.length > 0 && checked.length === rows.length}
                      onChange={(e) => setChecked(e.target.checked ? rows.map((r) => r.id) : [])}
                    />
                  </th>
                  <th className="py-3">Product</th>
                  <th className="w-[18%] py-3">Seller</th>
                  <th className="w-[12%] py-3">Price</th>
                  <th className="w-[16%] py-3">Status</th>
                  <th className="w-[140px] py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-[#f3f6fa] hover:bg-[#f8fbff]">
                    <td className="py-3 pr-2 align-top">
                      <input
                        type="checkbox"
                        checked={checked.includes(row.id)}
                        onChange={() => toggleChecked(row.id)}
                        aria-label={`Select ${row.title}`}
                      />
                    </td>
                    <td className="py-3 align-top">
                      <span className="flex min-w-0 items-start gap-2">
                        {row.thumbnail_url || row.photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={row.thumbnail_url || row.photo_url || ""} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f4f8fd] text-[#8a94a6]">▢</span>
                        )}
                        <span className="min-w-0">
                          <Link href={`/listing/${row.id}`} className="block truncate font-semibold text-[#0f1c3f] hover:text-[#3665f3]">
                            {row.title}
                          </Link>
                          <span className="block truncate text-[12px] text-[#8a94a6]">
                            {row.category || row.format} · {row.quantity} in stock · {when(row.created_at)}
                            {row.is_featured ? " · featured" : ""}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="py-3 align-top">
                      <span className="block truncate text-[#3a4a66]">{row.seller}</span>
                    </td>
                    <td className="py-3 align-top font-semibold">
                      {row.format === "auction" || row.format === "both"
                        ? money(row.auction_current_price ?? row.price)
                        : row.price != null
                          ? money(row.price)
                          : "-"}
                    </td>
                    <td className="py-3 align-top">
                      <span className="flex flex-wrap gap-1">
                        <StatusPill status={row.status} />
                        <StatusPill status={row.moderation_status} />
                      </span>
                    </td>
                    <td className="relative py-3 align-top">
                      <div className="relative" ref={menuId === row.id ? menuRef : undefined}>
                        <button
                          type="button"
                          disabled={busy}
                          aria-haspopup="menu"
                          aria-expanded={menuId === row.id}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[#e7eef6] bg-white px-3 text-[12px] font-semibold text-[#5b6780] hover:border-[#c9d8ff] hover:text-[#3665f3] disabled:opacity-50"
                          onClick={() => setMenuId((id) => (id === row.id ? null : row.id))}
                        >
                          Actions
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </button>
                        {menuId === row.id ? (
                          <div
                            role="menu"
                            className="absolute right-0 z-30 mt-1 w-44 overflow-hidden rounded-2xl border border-[#e7eef6] bg-white py-1 shadow-[0_12px_32px_-16px_rgba(15,28,63,0.35)]"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              className="block w-full px-3 py-2 text-left text-[13px] font-semibold text-[#3665f3] hover:bg-[#f4f8fd] disabled:opacity-50"
                              onClick={() => {
                                setMenuId(null);
                                void patch(row.id, { moderationStatus: "approved", status: "active" }, "Listing approved.");
                              }}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              className="block w-full px-3 py-2 text-left text-[13px] font-semibold text-[#3a4a66] hover:bg-[#f4f8fd] disabled:opacity-50"
                              onClick={() => {
                                setMenuId(null);
                                void patch(row.id, { featured: !row.is_featured }, row.is_featured ? "Unfeatured." : "Featured.");
                              }}
                            >
                              {row.is_featured ? "Unfeature" : "Feature"}
                            </button>
                            {(row.format === "auction" || row.format === "both") && row.status === "active" ? (
                              <button
                                type="button"
                                role="menuitem"
                                disabled={busy}
                                className="block w-full px-3 py-2 text-left text-[13px] font-semibold text-[#e5484d] hover:bg-[#fff5f5] disabled:opacity-50"
                                onClick={() => {
                                  setMenuId(null);
                                  void patch(row.id, { forceEndAuction: true }, "Auction force-ended.");
                                }}
                              >
                                End auction
                              </button>
                            ) : null}
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              className="block w-full px-3 py-2 text-left text-[13px] font-semibold text-[#e5484d] hover:bg-[#fff5f5] disabled:opacity-50"
                              onClick={() => {
                                setMenuId(null);
                                void patch(row.id, { moderationStatus: "rejected", status: "suspended" }, "Listing rejected.");
                              }}
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy || row.status === "removed"}
                              className="block w-full px-3 py-2 text-left text-[13px] font-semibold text-[#5b6780] hover:bg-[#f4f8fd] disabled:opacity-50"
                              onClick={() => {
                                setMenuId(null);
                                void unpublishListing(row.id);
                              }}
                            >
                              Unpublish
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              className="block w-full px-3 py-2 text-left text-[13px] font-semibold text-[#e5484d] hover:bg-[#fff5f5] disabled:opacity-50"
                              onClick={() => {
                                setMenuId(null);
                                void deleteListing(row.id, row.title);
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length ? <Empty title="No products yet" sub="Listings appear here after sellers publish them." /> : null}
          </div>
        </section>
    </div>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense fallback={<p className="text-[14px] text-[#6b7587]">Loading products…</p>}>
      <ProductsBoard />
    </Suspense>
  );
}
