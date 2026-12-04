"use client";

import { useEffect, useMemo, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { Empty, StatusPill, when } from "@/components/admin/admin-ui";
import { ticketNumber } from "@/lib/ticket-number";

type Ticket = {
  id: number;
  public_id: string;
  ticket_number?: string | null;
  subject: string;
  category: string;
  priority: string;
  status: string;
  email?: string;
  name?: string;
  created_at: string;
};

type TicketMessage = {
  id: number;
  body: string;
  created_at: string;
  sender_id?: number;
  sender_name?: string;
  from_staff?: boolean;
};

type Filter = "open" | "all" | "resolved" | "closed";

export default function AdminTicketsPage() {
  const [rows, setRows] = useState<Ticket[]>([]);
  const [filter, setFilter] = useState<Filter>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<TicketMessage[]>([]);
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setRows((await accountApi<{ data: Ticket[] }>("/api/v1/admin/tickets")).data);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Could not load tickets"));
  }, []);

  const visible = useMemo(() => {
    if (filter === "all") return rows;
    if (filter === "resolved") return rows.filter((r) => r.status === "resolved");
    if (filter === "closed") return rows.filter((r) => r.status === "closed");
    return rows.filter((r) => ["open", "assigned", "pending"].includes(r.status));
  }, [rows, filter]);

  const selected = rows.find((r) => r.public_id === selectedId) || null;
  const openCount = rows.filter((r) => ["open", "assigned", "pending"].includes(r.status)).length;

  useEffect(() => {
    if (!selectedId) {
      setThread([]);
      return;
    }
    accountApi<{ ticket: Ticket; messages: TicketMessage[] }>(`/api/v1/admin/tickets/${selectedId}`)
      .then((body) => setThread(body.messages || []))
      .catch(() => setThread([]));
  }, [selectedId]);

  async function patchTicket(payload: { status?: string; body?: string }, noticeText: string) {
    if (!selected) return;
    setError(null);
    setBusy(true);
    try {
      const refreshed = await accountApi<{ messages: TicketMessage[] }>(`/api/v1/admin/tickets/${selected.public_id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setNotice(noticeText);
      if (payload.body) setReply("");
      await load();
      setThread(refreshed.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update ticket");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    if (reply.trim().length < 2) {
      setError("Write a reply first.");
      return;
    }
    await patchTicket({ body: reply.trim() }, "Reply sent. The member can continue this conversation.");
  }

  const closed = selected?.status === "closed";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold text-[#0f1c3f]">Support tickets</h1>
          <p className="text-[14px] text-[#6b7587]">Reply in the thread. Close the ticket only after the issue is solved.</p>
        </div>
        {openCount > 0 ? (
          <span className="rounded-full bg-[#fff6e5] px-3 py-1.5 text-[13px] font-semibold text-[#b45309]">
            {openCount} open
          </span>
        ) : null}
      </div>
      {error ? <p className="nexlo-alert nexlo-alert-error">{error}</p> : null}
      {notice ? <p className="nexlo-alert nexlo-alert-info">{notice}</p> : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["open", "Open"],
            ["all", "All"],
            ["resolved", "Resolved"],
            ["closed", "Closed"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${
              filter === id ? "bg-[#3665f3] text-white" : "bg-[#f4f8fd] text-[#5b6780]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="nexlo-card overflow-hidden">
          <ul className="divide-y divide-[#eef2f7]">
            {visible.map((row) => {
              const active = selectedId === row.public_id;
              return (
                <li
                  key={row.public_id}
                  className={`cursor-pointer px-4 py-3 ${active ? "bg-[#eef4ff]" : "hover:bg-[#f8fbff]"}`}
                  onClick={() => setSelectedId(row.public_id)}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#0f1c3f]">{row.subject}</p>
                      <p className="text-[13px] text-[#6b7587]">
                        {row.name || row.email} · {row.category} · {row.priority} · {when(row.created_at)}
                      </p>
                    </div>
                    <StatusPill status={row.status} />
                  </div>
                </li>
              );
            })}
          </ul>
          {!visible.length ? <Empty title="No tickets" sub="New support requests will show up here." /> : null}
        </section>

        <aside className="nexlo-card h-fit p-5 xl:sticky xl:top-24">
          {selected ? (
            <div className="space-y-4">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8a94a6]">Ticket</p>
                <h2 className="mt-1 text-[18px] font-extrabold text-[#0f1c3f]">{selected.subject}</h2>
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8a94a6]">
                  {selected.ticket_number || ticketNumber(selected.id) || "Ticket"}
                </p>
              </div>
              <StatusPill status={selected.status} />
              <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-[#f7fafd] p-3">
                {thread.length ? (
                  thread.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg px-3 py-2 text-[13px] shadow-sm ${
                        msg.from_staff ? "ml-4 bg-[#eef4ff] text-[#0f1c3f]" : "mr-4 bg-white text-[#3a4a66]"
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-[#8a94a6]">
                        {msg.from_staff ? "Support" : msg.sender_name || "Member"}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap">{msg.body}</p>
                      <p className="mt-1 text-[11px] text-[#8a94a6]">{when(msg.created_at)}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-[13px] text-[#8a94a6]">No messages yet.</p>
                )}
              </div>
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={3}
                placeholder={closed ? "This ticket is closed." : "Write a reply…"}
                disabled={busy || closed}
                className="w-full rounded-xl border border-[#e7eef6] px-3 py-2 text-[13px] disabled:bg-[#f7fafd]"
              />
              <div className="flex flex-col gap-2">
                <button type="button" disabled={busy || closed} className="nexlo-btn nexlo-btn-blue" onClick={() => void sendReply()}>
                  Reply
                </button>
                <button
                  type="button"
                  disabled={busy || closed}
                  className="nexlo-btn-ghost h-10"
                  onClick={() => void patchTicket({ status: "pending" }, "Marked pending. Waiting on the member.")}
                >
                  Mark pending
                </button>
                <button
                  type="button"
                  disabled={busy || closed}
                  className="h-10 rounded-full border border-[#e7eef6] text-[13px] font-semibold text-[#5b6780]"
                  onClick={() => void patchTicket({ status: "resolved" }, "Marked resolved. Close it when the member confirms it is solved.")}
                >
                  Resolve
                </button>
                <button
                  type="button"
                  disabled={busy || closed}
                  className="h-10 rounded-full border border-[#3665f3] text-[13px] font-semibold text-[#3665f3]"
                  onClick={() => void patchTicket({ status: "closed" }, "Ticket closed.")}
                >
                  Close
                </button>
                <p className="text-[12px] leading-relaxed text-[#8a94a6]">
                  Reply keeps the conversation open. Close only after the issue is solved.
                </p>
              </div>
            </div>
          ) : (
            <Empty title="Select a ticket" sub="Open a request to read the thread and reply." />
          )}
        </aside>
      </div>
    </div>
  );
}
