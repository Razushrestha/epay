"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { accountApi, getToken } from "@/lib/account-api";
import type { AdminQueues } from "@/lib/staff-nav";
import { presentNotification } from "@/lib/notification-style";
import { NotificationIcon } from "@/components/notifications/NotificationIcon";

type Note = {
  id: number;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

const QUEUE_LINKS: { key: keyof AdminQueues; label: string; href: string }[] = [
  { key: "kyc", label: "KYC", href: "/admin/kyc" },
  { key: "appeals", label: "Appeals", href: "/admin/appeals" },
  { key: "payouts", label: "Payouts", href: "/admin/payouts" },
  { key: "disputes", label: "Disputes", href: "/admin/disputes" },
  { key: "tickets", label: "Tickets", href: "/admin/tickets" },
  { key: "moderation", label: "Moderation", href: "/admin/moderation" },
  { key: "messages", label: "Messages", href: "/admin/messages" },
];

export function NotificationBell({
  variant = "default",
  queues = {},
  live = false,
}: {
  variant?: "default" | "staff";
  queues?: AdminQueues;
  live?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [shadeReady, setShadeReady] = useState(false);
  const [unread, setUnread] = useState(0);
  const [rows, setRows] = useState<Note[]>([]);
  const staff = variant === "staff";
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Phones render the panel as a full-width sheet pinned under the bell's row,
  // so we track where that row ends (bell bottom) instead of anchoring to the bell's x.
  const [sheetTop, setSheetTop] = useState(64);

  const measure = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setSheetTop(Math.max(8, Math.round(rect.bottom + 8)));
  }, []);

  useEffect(() => {
    if (!open) {
      setShadeReady(false);
      return;
    }
    const arm = window.setTimeout(() => setShadeReady(true), 250);
    measure();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeInbox();
      }
    };
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(arm);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, measure]);

  async function load() {
    if (!getToken()) return;
    try {
      const body = await accountApi<{ data: Note[]; unread: number }>("/api/v1/notifications");
      setRows(body.data);
      setUnread(body.unread);
    } catch {
      /* signed out or API down */
    }
  }

  useEffect(() => {
    load();
    const t = window.setInterval(load, staff ? 15000 : 20000);
    return () => window.clearInterval(t);
  }, [staff]);

  async function dismissSeen(id?: number) {
    try {
      const body = await accountApi<{ data: { unread?: number } }>("/api/v1/notifications/read", {
        method: "POST",
        body: JSON.stringify(id ? { id } : {}),
      });
      if (id) {
        setRows((prev) => prev.filter((row) => row.id !== id));
        setUnread(body.data?.unread ?? Math.max(0, unread - 1));
      } else {
        setRows([]);
        setUnread(0);
      }
    } catch {
      if (id) {
        setRows((prev) => prev.filter((row) => row.id !== id));
        setUnread((n) => Math.max(0, n - 1));
      } else {
        setRows([]);
        setUnread(0);
      }
    }
  }

  function closeInbox() {
    setOpen(false);
  }

  async function toggleOpen() {
    if (open) {
      closeInbox();
      return;
    }
    setOpen(true);
    await load();
  }

  const queueTotal = QUEUE_LINKS.reduce((sum, item) => sum + Number(queues[item.key] || 0), 0);
  const badge = staff ? unread + queueTotal : unread;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={staff ? "Staff inbox" : "Notifications"}
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          void toggleOpen();
        }}
        className="relative rounded-full p-2 text-[#3a4a66] hover:bg-[#f3f7fc]"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
          <path d="M6 9a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8Z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {badge > 0 ? (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff4d6d] px-1 text-[10px] font-bold text-white">
            {badge > 9 ? "9+" : badge}
          </span>
        ) : null}
        {staff && live ? (
          <span className="absolute bottom-1 right-1 h-2 w-2 rounded-full bg-[#12a37e] ring-2 ring-white" title="Live queues" />
        ) : null}
      </button>
      {open && shadeReady ? (
        <button
          type="button"
          aria-label="Close notifications"
          tabIndex={-1}
          className="fixed inset-0 z-30 cursor-default bg-[#0f1c3f]/25 sm:bg-transparent"
          onClick={() => closeInbox()}
        />
      ) : null}
      {open ? (
        <div
          role="dialog"
          aria-label={staff ? "Staff inbox" : "Notifications"}
          style={{ ["--np-top" as string]: `${sheetTop}px` }}
          className={`fixed inset-x-3 top-[var(--np-top)] z-50 flex max-h-[calc(100dvh-var(--np-top)-0.75rem)] flex-col overflow-hidden rounded-[22px] border border-[#e7eef6] bg-white shadow-[0_16px_40px_-18px_rgba(15,28,63,0.35)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[min(70dvh,480px)] sm:w-[min(calc(100vw-1.5rem),var(--np-w))] ${
            staff ? "sm:[--np-w:360px]" : "sm:[--np-w:340px]"
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#eef2f7] px-4 py-3">
            <div>
              <p className="text-[14px] font-bold text-[#0f1c3f]">{staff ? "Staff inbox" : "Notifications"}</p>
              {staff ? (
                <p className="text-[11px] text-[#8a94a6]">{live ? "Live queue feed connected" : "Polling queues"}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {rows.length ? (
                <button
                  type="button"
                  className="shrink-0 rounded-lg px-2 py-1.5 text-[12px] font-medium text-[#6b7587] hover:bg-[#f3f7fc]"
                  onClick={() => void dismissSeen()}
                >
                  Mark read
                </button>
              ) : null}
              <Link
                href={staff ? "/admin" : "/account?tab=preferences"}
                className="shrink-0 rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#3665f3] hover:bg-[#f3f7fc] sm:text-[12px]"
                onClick={() => closeInbox()}
              >
                {staff ? "Dashboard" : "Preferences"}
              </Link>
            </div>
          </div>

          {staff ? (
            <div className="border-b border-[#eef2f7] bg-[#f7faff] px-3 py-3">
              <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8a94a6]">Action queues</p>
              <div className="grid grid-cols-2 gap-1.5">
                {QUEUE_LINKS.map((item) => {
                  const count = Number(queues[item.key] || 0);
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => closeInbox()}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-[12.5px] ${
                        count > 0 ? "bg-white text-[#0f1c3f] shadow-sm" : "text-[#8a94a6]"
                      }`}
                    >
                      <span className="font-medium">{item.label}</span>
                      <span className={`font-bold ${count > 0 ? "text-[#e5484d]" : ""}`}>{count}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}

          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {staff
              ? QUEUE_LINKS.filter((item) => Number(queues[item.key] || 0) > 0).map((item) => {
                  const count = Number(queues[item.key] || 0);
                  return (
                    <li key={`queue-${item.key}`} className="border-b border-[#f3f6fa]">
                      <Link
                        href={item.href}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#eef4ff]"
                        onClick={() => closeInbox()}
                      >
                        <span>
                          <p className="text-[13.5px] font-semibold text-[#0f1c3f]">{item.label}</p>
                          <p className="text-[12px] text-[#5b6780]">
                            {count} open {count === 1 ? "item" : "items"} waiting in this queue.
                          </p>
                        </span>
                        <span className="text-[14px] font-bold text-[#e5484d]">{count}</span>
                      </Link>
                    </li>
                  );
                })
              : null}
            {rows.length === 0 && !(staff && QUEUE_LINKS.some((item) => Number(queues[item.key] || 0) > 0)) ? (
              <li className="px-4 py-8 text-center text-[13px] text-[#8a94a6]">
                {staff ? "No new staff notes. Queue badges above stay live." : "No new notifications."}
              </li>
            ) : (
              rows.map((row) => {
                const notice = presentNotification(row);
                return (
                  <li key={row.id} className="border-b border-[#f3f6fa] bg-[#f7faff]">
                    <Link
                      href={row.href || (staff ? "/admin" : "/account")}
                      className="flex gap-3 px-4 py-3.5 hover:bg-[#eef4ff] active:bg-[#e8f0fd] sm:py-3"
                      onClick={() => {
                        void dismissSeen(row.id);
                        closeInbox();
                      }}
                    >
                      <NotificationIcon icon={notice.icon} bg={notice.bg} fg={notice.fg} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <p className="break-words text-[14px] font-semibold leading-snug text-[#0f1c3f] sm:text-[13.5px]">
                            {notice.title}
                          </p>
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#3665f3]" aria-label="New" />
                        </span>
                        <p className="mt-0.5 line-clamp-2 break-words text-[13px] leading-snug text-[#5b6780] sm:text-[12.5px]">
                          {notice.description}
                        </p>
                        <p className="mt-1 text-[11px] text-[#8a94a6]">{new Date(row.created_at).toLocaleString()}</p>
                      </span>
                    </Link>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
