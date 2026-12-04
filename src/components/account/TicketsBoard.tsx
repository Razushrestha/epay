"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { AccountEmpty, AccountSection } from "@/components/account/AccountChrome";
import { StatusPill } from "@/components/commerce/BuyShell";
import { ticketNumber } from "@/lib/ticket-number";
import { when } from "@/components/admin/admin-ui";
import { SUPPORT_CHAT_OPEN } from "@/components/support/SupportChatWidget";

type Ticket = {
  id: number;
  public_id: string;
  ticket_number?: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  created_at: string;
};

const CATEGORIES = [
  { id: "general", label: "General", hint: "Questions and other issues" },
  { id: "order", label: "Order", hint: "Bids, buys, and shipping" },
  { id: "return", label: "Return", hint: "Refunds and items sent back" },
  { id: "payout", label: "Payout", hint: "Seller wallet and banks" },
  { id: "account", label: "Account", hint: "Login, email, and profile" },
] as const;

const field =
  "h-11 w-full rounded-2xl border border-[#d9e2ef] bg-[#f7faff] px-4 text-[14.5px] text-[#0f1c3f] outline-none transition placeholder:text-[#9aa6b8] hover:border-[#c5d3ea] focus:border-[#3665f3] focus:bg-white focus:ring-4 focus:ring-[#3665f3]/10";

export function TicketCompose({
  defaultCategory = "general",
  onCreated,
}: {
  defaultCategory?: string;
  onCreated?: (ticket?: Ticket) => void | Promise<void>;
}) {
  const [form, setForm] = useState({ subject: "", body: "", category: defaultCategory });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const created = await accountApi<{ data: Ticket }>("/api/v1/tickets", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm({ subject: "", body: "", category: defaultCategory });
      await onCreated?.(created.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the ticket.");
    } finally {
      setBusy(false);
    }
  }

  const selected = CATEGORIES.find((item) => item.id === form.category) ?? CATEGORIES[0];

  return (
    <form
      onSubmit={submit}
      className="overflow-hidden rounded-[22px] border border-[#dce6f4] bg-white shadow-[0_18px_40px_-28px_rgba(15,28,63,0.45)]"
    >
      <div className="relative overflow-hidden bg-[linear-gradient(120deg,#eaf1ff_0%,#f4f8ff_55%,#e8fff8_100%)] px-5 py-5 sm:px-6">
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#3665f3]/10" />
        <div className="pointer-events-none absolute bottom-0 right-16 h-20 w-20 rounded-full bg-[#08c4a6]/15" />
        <div className="relative flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#3665f3] shadow-sm ring-1 ring-[#d7e3f4]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 7h16v3l-1.5 1.5L20 13v4H4v-4l1.5-1.5L4 10V7Z" />
              <path d="M9 7V5.5A3 3 0 0 1 12 2.5 3 3 0 0 1 15 5.5V7" />
            </svg>
          </span>
          <div>
            <p className="text-[20px] font-extrabold tracking-tight text-[#0f1c3f]">New ticket</p>
            <p className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-[#5b6780]">
              Tell us what went wrong. We reply here, usually within one business day.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        {error ? <p className="nexlo-alert nexlo-alert-error">{error}</p> : null}

        <fieldset>
          <legend className="text-[13px] font-semibold text-[#0f1c3f]">Topic</legend>
          <p className="mt-0.5 text-[12.5px] text-[#6b7587]">{selected.hint}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CATEGORIES.map((item) => {
              const active = form.category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setForm({ ...form, category: item.id })}
                  className={`rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${
                    active
                      ? "bg-[#3665f3] text-white shadow-[0_8px_18px_-10px_rgba(54,101,243,0.9)]"
                      : "border border-[#d9e2ef] bg-[#f7faff] text-[#3a4a66] hover:border-[#3665f3]/40 hover:bg-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className="text-[13px] font-semibold text-[#0f1c3f]">Subject</span>
          <input
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            placeholder="Short summary, for example Missing payout"
            required
            maxLength={120}
            className={`${field} mt-1.5`}
          />
        </label>

        <label className="block">
          <span className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-semibold text-[#0f1c3f]">Details</span>
            <span className="text-[12px] text-[#8a94a6]">{form.body.length}/2000</span>
          </span>
          <textarea
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value.slice(0, 2000) })}
            placeholder="What happened, order number if you have one, and what you need from us."
            required
            rows={6}
            className="mt-1.5 min-h-[140px] w-full resize-y rounded-2xl border border-[#d9e2ef] bg-[#f7faff] px-4 py-3 text-[14.5px] leading-relaxed text-[#0f1c3f] outline-none transition placeholder:text-[#9aa6b8] hover:border-[#c5d3ea] focus:border-[#3665f3] focus:bg-white focus:ring-4 focus:ring-[#3665f3]/10"
          />
        </label>

        <div className="flex flex-col gap-3 border-t border-[#eef3f9] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12.5px] leading-relaxed text-[#6b7587]">
            Include an order or listing number when you can. Do not send passwords.
          </p>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#3665f3] px-6 text-[14.5px] font-semibold text-white shadow-[0_12px_24px_-12px_rgba(54,101,243,0.9)] transition hover:bg-[#2953c6] disabled:opacity-60"
          >
            {busy ? "Sending…" : "Submit ticket"}
          </button>
        </div>
      </div>
    </form>
  );
}

type TicketMessage = {
  id: number;
  body: string;
  created_at: string;
  sender_name?: string;
  from_staff?: boolean;
};

export function TicketsBoard() {
  const [rows, setRows] = useState<Ticket[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [thread, setThread] = useState<TicketMessage[]>([]);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setRows((await accountApi<{ data: Ticket[] }>("/api/v1/tickets")).data);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Could not load tickets"));
  }, []);

  useEffect(() => {
    if (!openId) {
      setThread([]);
      return;
    }
    accountApi<{ messages: TicketMessage[] }>(`/api/v1/tickets/${openId}`)
      .then((body) => setThread(body.messages || []))
      .catch(() => setThread([]));
  }, [openId]);

  return (
    <AccountSection
      title="Support"
      body="Open a ticket and keep the conversation going here. We close it only after the issue is solved."
      aside={
        <Link href="/resolution" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
          Resolution Center →
        </Link>
      }
    >
      {error ? <p className="nexlo-alert nexlo-alert-error mb-4">{error}</p> : null}
      {notice ? <p className="nexlo-alert nexlo-alert-ok mb-4">{notice}</p> : null}

      <TicketCompose
        onCreated={async (ticket) => {
          const number = ticket?.ticket_number || ticketNumber(ticket?.id);
          setNotice(number ? `Ticket ${number} opened. We will reply here.` : "Ticket opened. We will reply here.");
          window.dispatchEvent(
            new CustomEvent(SUPPORT_CHAT_OPEN, { detail: { ticketId: ticket?.public_id } }),
          );
          await load();
        }}
      />

      {rows.length === 0 ? (
        <div className="mt-5">
          <AccountEmpty title="No tickets yet" body="When you submit a ticket, it will appear here with a ticket number and status." />
        </div>
      ) : (
        <ul className="mt-5 space-y-2.5">
          {rows.map((row) => {
            const expanded = openId === row.public_id;
            const closed = row.status === "closed";
            return (
              <li
                key={row.public_id}
                className="rounded-2xl border border-[#e7eef6] bg-white p-4 shadow-[0_10px_24px_-22px_rgba(15,28,63,0.5)]"
              >
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
                  onClick={() => setOpenId(expanded ? null : row.public_id)}
                >
                  <div>
                    <p className="text-[12.5px] font-semibold tracking-wide text-[#3665f3]">
                      {row.ticket_number || ticketNumber(row.id)}
                    </p>
                    <p className="mt-0.5 text-[15px] font-bold text-[#0f1c3f]">{row.subject}</p>
                    <p className="mt-0.5 text-[12.5px] text-[#6b7587]">
                      {expanded ? "Hide conversation" : "Open conversation"}
                    </p>
                  </div>
                  <StatusPill status={row.status} />
                </button>
                {expanded ? (
                  <div className="mt-4 space-y-3 border-t border-[#eef3f9] pt-4">
                    <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-[#f7fafd] p-3">
                      {thread.length ? (
                        thread.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-lg px-3 py-2 text-[13px] shadow-sm ${
                              msg.from_staff ? "mr-4 bg-[#eef4ff] text-[#0f1c3f]" : "ml-4 bg-white text-[#3a4a66]"
                            }`}
                          >
                            <p className="text-[11px] font-semibold text-[#8a94a6]">
                              {msg.from_staff ? "Support" : "You"}
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap">{msg.body}</p>
                            <p className="mt-1 text-[11px] text-[#8a94a6]">{when(msg.created_at)}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-[13px] text-[#8a94a6]">No messages yet.</p>
                      )}
                    </div>
                    {closed ? (
                      <p className="text-[13px] text-[#6b7587]">This ticket is closed.</p>
                    ) : (
                      <>
                        <textarea
                          value={reply}
                          onChange={(e) => setReply(e.target.value)}
                          rows={3}
                          placeholder="Reply to support…"
                          className="w-full rounded-xl border border-[#e7eef6] px-3 py-2 text-[13px]"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          className="inline-flex h-10 items-center justify-center rounded-full bg-[#3665f3] px-5 text-[13.5px] font-semibold text-white disabled:opacity-60"
                          onClick={async () => {
                            if (reply.trim().length < 2) {
                              setError("Write a reply first.");
                              return;
                            }
                            setError(null);
                            setBusy(true);
                            try {
                              const body = await accountApi<{ messages: TicketMessage[] }>(`/api/v1/tickets/${row.public_id}`, {
                                method: "POST",
                                body: JSON.stringify({ body: reply.trim() }),
                              });
                              setReply("");
                              setThread(body.messages || []);
                              setNotice("Reply sent.");
                              await load();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : "Could not send the reply.");
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {busy ? "Sending…" : "Reply"}
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </AccountSection>
  );
}
