"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { accountApi, getToken, PROFILE_EVENT } from "@/lib/account-api";
import { ticketNumber } from "@/lib/ticket-number";
import { when } from "@/components/admin/admin-ui";

export const SUPPORT_CHAT_OPEN = "mero-support-open";

type Ticket = {
  id: number;
  public_id: string;
  ticket_number?: string | null;
  subject: string;
  category?: string;
  status: string;
  email?: string;
  name?: string;
  created_at: string;
  updated_at?: string;
  last_message_id?: number | null;
  last_from_staff?: boolean | null;
  other_message_ids?: number[] | string | null;
};

type TicketMessage = {
  id: number;
  body: string;
  created_at: string;
  sender_name?: string;
  from_staff?: boolean;
};

const OPEN_STATUSES = new Set(["open", "assigned"]);
const SEEN_PREFIX = "mero_chat_seen_";

function isOpen(status: string) {
  return OPEN_STATUSES.has(status);
}

function seenKey(ticketId: string) {
  return `${SEEN_PREFIX}${ticketId}`;
}

function readSeen(ticketId: string) {
  if (typeof window === "undefined") return 0;
  return Number(localStorage.getItem(seenKey(ticketId)) || 0) || 0;
}

function writeSeen(ticketId: string, messageId: number) {
  if (typeof window === "undefined" || !messageId) return;
  const prev = readSeen(ticketId);
  if (messageId > prev) localStorage.setItem(seenKey(ticketId), String(messageId));
}

function otherMessageIds(row: Ticket) {
  const raw = row.other_message_ids;
  if (Array.isArray(raw)) return raw.map(Number).filter((id) => id > 0);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.map(Number).filter((id) => id > 0) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function unreadOnTicket(row: Ticket, selectedId: string | null, open: boolean) {
  if (open && selectedId === row.public_id) return 0;
  const seen = readSeen(row.public_id);
  return otherMessageIds(row).filter((id) => id > seen).length;
}

function normalizeMessage(msg: TicketMessage): TicketMessage {
  const flag = msg.from_staff as unknown;
  return {
    ...msg,
    from_staff: flag === true || flag === "t" || flag === "true" || flag === 1,
  };
}

function ChatIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
      <path d="M4 12a8 8 0 1 1 3.2 6.4L4 20l1.2-3.2A8 8 0 0 1 4 12Z" />
      <path d="M8.5 11.5h7M8.5 14.5h4.5" />
    </svg>
  );
}

export function SupportChatWidget() {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [staff, setStaff] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [heldSelected, setHeldSelected] = useState<Ticket | null>(null);
  const ticketFetch = useRef(0);
  const [thread, setThread] = useState<TicketMessage[]>([]);
  const [compose, setCompose] = useState(false);
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const selected = tickets.find((row) => row.public_id === selectedId) || heldSelected;
  const closed = selected?.status === "closed";
  const resolved = selected?.status === "resolved";
  const itemPath = (id: string) => (staff ? `/api/v1/admin/tickets/${id}` : `/api/v1/tickets/${id}`);

  const loadSession = useCallback(async () => {
    if (!getToken()) {
      setSignedIn(false);
      setStaff(false);
      setTickets([]);
      setSessionReady(true);
      return;
    }
    setSignedIn(true);
    try {
      const account = await accountApi<{ user: { isStaff?: boolean } }>("/api/v1/account");
      const isStaff = Boolean(account.user?.isStaff);
      if (isStaff) {
        const status = await accountApi<{ youAreStaff?: boolean }>("/api/v1/admin/status").catch(() => ({ youAreStaff: true }));
        setStaff(Boolean(status.youAreStaff ?? true));
      } else {
        setStaff(false);
      }
    } catch {
      if (!getToken()) {
        setSignedIn(false);
        setStaff(false);
      }
    } finally {
      setSessionReady(true);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    if (!getToken()) return;
    const n = ++ticketFetch.current;
    try {
      const body = await accountApi<{ data: Ticket[] }>(staff ? "/api/v1/admin/tickets" : "/api/v1/tickets");
      if (n !== ticketFetch.current) return;
      const rows = body.data || [];
      setTickets((prev) => (rows.length || !prev.length ? rows : prev));
    } catch {
      /* keep last list */
    }
  }, [staff]);

  const loadThread = useCallback(
    async (id: string) => {
      try {
        const body = await accountApi<{ messages?: TicketMessage[] }>(itemPath(id));
        const rows = (body.messages || []).map(normalizeMessage);
        setThread((prev) => {
          if (!rows.length && prev.length) return prev;
          if (rows.length < prev.length && !rows.some((msg) => prev.some((old) => old.id === msg.id))) {
            return prev;
          }
          return rows;
        });
      } catch {
        /* keep the last thread if a poll fails */
      }
    },
    [staff],
  );

  useEffect(() => {
    void loadSession();
    const onProfile = () => void loadSession();
    window.addEventListener(PROFILE_EVENT, onProfile);
    window.addEventListener("storage", onProfile);
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ ticketId?: string }>).detail;
      setOpen(true);
      if (detail?.ticketId) {
        setSelectedId(detail.ticketId);
        setCompose(false);
      }
    };
    window.addEventListener(SUPPORT_CHAT_OPEN, onOpen);
    return () => {
      window.removeEventListener(PROFILE_EVENT, onProfile);
      window.removeEventListener("storage", onProfile);
      window.removeEventListener(SUPPORT_CHAT_OPEN, onOpen);
    };
  }, [loadSession]);

  useEffect(() => {
    if (!sessionReady || !signedIn) return;
    void loadTickets();
    const ms = open ? 8000 : 12000;
    const timer = window.setInterval(() => void loadTickets(), ms);
    return () => window.clearInterval(timer);
  }, [sessionReady, signedIn, staff, open, loadTickets]);

  useEffect(() => {
    if (!open || !selectedId) return;
    void loadThread(selectedId);
    const timer = window.setInterval(() => void loadThread(selectedId), 6000);
    return () => window.clearInterval(timer);
  }, [open, selectedId, loadThread]);

  useEffect(() => {
    if (!selectedId) return;
    const row = tickets.find((item) => item.public_id === selectedId);
    if (row) setHeldSelected(row);
  }, [tickets, selectedId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [thread, open, selectedId]);

  useEffect(() => {
    if (!open || !selectedId || !thread.length) return;
    const maxId = Math.max(...thread.map((msg) => Number(msg.id) || 0), 0);
    writeSeen(selectedId, maxId);
  }, [open, selectedId, thread]);

  const badge = tickets.reduce((sum, row) => sum + unreadOnTicket(row, selectedId, open), 0);

  async function sendReply() {
    if (!selected) return;
    if (reply.trim().length < 2) {
      setError("Write a short message first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = staff
        ? await accountApi<{ messages: TicketMessage[] }>(itemPath(selected.public_id), {
            method: "PATCH",
            body: JSON.stringify({ body: reply.trim() }),
          })
        : await accountApi<{ messages: TicketMessage[] }>(itemPath(selected.public_id), {
            method: "POST",
            body: JSON.stringify({ body: reply.trim() }),
          });
      setReply("");
      const rows = (body.messages || []).map(normalizeMessage);
      setThread((prev) => (rows.length ? rows : prev));
      if (rows.length && selected) writeSeen(selected.public_id, Math.max(...rows.map((msg) => Number(msg.id) || 0)));
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the message.");
    } finally {
      setBusy(false);
    }
  }

  async function createTicket(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await accountApi<{ data: Ticket }>("/api/v1/tickets", {
        method: "POST",
        body: JSON.stringify({ subject: subject.trim(), body: details.trim(), category: "general" }),
      });
      setSubject("");
      setDetails("");
      setCompose(false);
      await loadTickets();
      if (created.data?.public_id) {
        setSelectedId(created.data.public_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the ticket.");
    } finally {
      setBusy(false);
    }
  }

  async function setTicketStatus(status: "pending" | "resolved" | "closed") {
    if (!selected || !staff) return;
    setBusy(true);
    setError(null);
    try {
      await accountApi(itemPath(selected.public_id), {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadTickets();
      await loadThread(selected.public_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the ticket.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pointer-events-none fixed bottom-[max(16px,env(safe-area-inset-bottom))] right-4 z-50 sm:right-5">
      {open ? (
        <div className="pointer-events-auto mb-3 flex h-[min(72vh,560px)] w-[min(calc(100vw-24px),380px)] flex-col overflow-hidden rounded-[24px] border border-[#d7e3f4] bg-white shadow-[0_24px_60px_-24px_rgba(15,28,63,0.55)]">
          <header className="flex items-center gap-3 bg-[#0f1c3f] px-4 py-3 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3665f3]">
              <ChatIcon />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-extrabold">
                {staff ? "Support inbox" : "Chat with MeroAuction"}
              </p>
              <p className="truncate text-[11.5px] text-white/70">
                {selected
                  ? selected.ticket_number || ticketNumber(selected.id)
                  : staff
                    ? "Tickets from buyers and sellers"
                    : "We reply here on your tickets"}
              </p>
            </div>
            <button
              type="button"
              className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>

          {!signedIn ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-[15px] font-bold text-[#0f1c3f]">Sign in to message support</p>
              <p className="text-[13px] leading-relaxed text-[#6b7587]">
                Your tickets stay in this chat so you and the team can keep talking until the issue is solved.
              </p>
              <Link href="/login" className="nexlo-btn nexlo-btn-blue h-10 px-5">
                Sign in
              </Link>
            </div>
          ) : compose && !staff ? (
            <form onSubmit={createTicket} className="flex min-h-0 flex-1 flex-col p-4">
              <button type="button" className="mb-3 text-left text-[12.5px] font-semibold text-[#3665f3]" onClick={() => setCompose(false)}>
                ← Back to tickets
              </button>
              {error ? <p className="mb-2 text-[12.5px] text-[#b42318]">{error}</p> : null}
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                maxLength={120}
                placeholder="Subject"
                className="h-10 rounded-xl border border-[#e7eef6] px-3 text-[13px]"
              />
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value.slice(0, 2000))}
                required
                rows={6}
                placeholder="What happened?"
                className="mt-2 min-h-0 flex-1 resize-none rounded-xl border border-[#e7eef6] px-3 py-2 text-[13px]"
              />
              <button type="submit" disabled={busy} className="nexlo-btn nexlo-btn-blue mt-3 h-10">
                {busy ? "Sending…" : "Start ticket"}
              </button>
            </form>
          ) : selected ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[#eef3f9] px-4 py-2">
                <button
                  type="button"
                  className="text-[12.5px] font-semibold text-[#3665f3]"
                  onClick={() => {
                    setSelectedId(null);
                    setHeldSelected(null);
                    setThread([]);
                  }}
                >
                  ← All tickets
                </button>
                <span className="min-w-0 truncate text-right text-[12px] font-semibold capitalize text-[#6b7587]">
                  {selected.subject} · {selected.status}
                </span>
              </div>
              <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#f4f8fd] px-3 py-3">
                {thread.length ? (
                  thread.map((msg) => {
                    const mine = staff ? Boolean(msg.from_staff) : !msg.from_staff;
                    return (
                      <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed shadow-sm ${
                            mine ? "rounded-br-md bg-[#3665f3] text-white" : "rounded-bl-md bg-white text-[#0f1c3f]"
                          }`}
                        >
                          <p className={`text-[10.5px] font-semibold ${mine ? "text-white/70" : "text-[#8a94a6]"}`}>
                            {msg.from_staff ? "Support" : msg.sender_name || "You"}
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{msg.body}</p>
                          <p className={`mt-1 text-[10.5px] ${mine ? "text-white/60" : "text-[#8a94a6]"}`}>{when(msg.created_at)}</p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-8 text-center text-[13px] text-[#8a94a6]">No messages yet.</p>
                )}
              </div>
              {error ? <p className="px-4 pt-2 text-[12.5px] text-[#b42318]">{error}</p> : null}
              {closed ? (
                <p className="px-4 py-3 text-[13px] text-[#6b7587]">This ticket is closed.</p>
              ) : (
                <div className="border-t border-[#eef3f9] p-3">
                  <div className="flex items-end gap-2">
                    <textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      rows={2}
                      placeholder={resolved ? "Ticket is resolved. Reply if you still need to follow up…" : "Write a message…"}
                      className="min-h-[44px] flex-1 resize-none rounded-xl border border-[#e7eef6] px-3 py-2 text-[13px]"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void sendReply();
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      className="h-10 shrink-0 rounded-full bg-[#3665f3] px-4 text-[13px] font-semibold text-white disabled:opacity-60"
                      onClick={() => void sendReply()}
                    >
                      Send
                    </button>
                  </div>
                  {staff ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy || selected.status === "pending"}
                        className="h-8 rounded-full border border-[#3665f3] px-3 text-[12px] font-semibold text-[#3665f3] disabled:opacity-40"
                        onClick={() => void setTicketStatus("pending")}
                      >
                        Mark pending
                      </button>
                      <button
                        type="button"
                        disabled={busy || resolved}
                        className="h-8 rounded-full border border-[#e7eef6] px-3 text-[12px] font-semibold text-[#5b6780] disabled:opacity-40"
                        onClick={() => void setTicketStatus("resolved")}
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="h-8 rounded-full border border-[#f5c2c7] px-3 text-[12px] font-semibold text-[#e5484d] disabled:opacity-40"
                        onClick={() => void setTicketStatus("closed")}
                      >
                        Close
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto">
                {tickets.length ? (
                  <ul className="divide-y divide-[#eef3f9]">
                    {tickets.map((row) => (
                      <li key={row.public_id}>
                        <button
                          type="button"
                          className="flex w-full items-start justify-between gap-2 px-4 py-3 text-left hover:bg-[#f8fbff]"
                          onClick={() => {
                            setSelectedId(row.public_id);
                            setHeldSelected(row);
                            setCompose(false);
                          }}
                        >
                          <span>
                            <span className="block text-[11.5px] font-semibold text-[#3665f3]">
                              {row.ticket_number || ticketNumber(row.id)}
                            </span>
                            <span className="mt-0.5 block text-[13.5px] font-bold text-[#0f1c3f]">{row.subject}</span>
                            <span className="mt-0.5 block text-[12px] text-[#8a94a6]">
                              {staff ? row.name || row.email : row.status} · {when(row.updated_at || row.created_at)}
                            </span>
                          </span>
                          <span
                            className={`mt-1 shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold capitalize ${
                              isOpen(row.status) ? "bg-[#fff4d6] text-[#9a6700]" : "bg-[#f4f8fd] text-[#5b6780]"
                            }`}
                          >
                            {row.status}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-5 py-10 text-center text-[13.5px] leading-relaxed text-[#6b7587]">
                    {staff ? "No tickets yet." : "No tickets yet. Start one and we will reply in this chat."}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#eef3f9] px-4 py-3">
                {staff ? (
                  <Link href="/admin/tickets" className="text-[12.5px] font-semibold text-[#3665f3]">
                    Open tickets desk
                  </Link>
                ) : (
                  <>
                    <Link href="/account?tab=tickets" className="text-[12.5px] font-semibold text-[#3665f3]">
                      All tickets
                    </Link>
                    <button type="button" className="nexlo-btn nexlo-btn-blue h-9 px-4 text-[13px]" onClick={() => setCompose(true)}>
                      New ticket
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      <button
        type="button"
        className="pointer-events-auto relative ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#3665f3] text-white shadow-[0_16px_32px_-12px_rgba(54,101,243,0.9)] hover:bg-[#2953c6]"
        aria-label={open ? "Close support chat" : badge ? `Open support chat, ${badge} new` : "Open support chat"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <ChatIcon />
        )}
        {badge > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-[#e5484d] px-1 text-center text-[10px] font-bold leading-[18px] text-white">
            {badge > 9 ? "9+" : `+${badge}`}
          </span>
        ) : null}
      </button>
    </div>
  );
}
