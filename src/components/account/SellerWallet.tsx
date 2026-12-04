"use client";

import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { BankDetailsForm } from "@/components/account/BankDetailsForm";
import { bankDetailsError } from "@/lib/bank-details";

type Wallet = {
  wallet: { available_balance: number; pending_balance: number; lifetime_earnings: number } | null;
  accounts: { id: number; method: string; label: string | null; details?: unknown; is_default: boolean }[];
  payouts: { public_id: string; amount: number; method: string; status: string; created_at: string; admin_note: string | null }[];
  invoices: { order_number: string; commission: number; net_to_seller: number; created_at: string }[];
};

const money = (n: number) => `NPR ${Number(n || 0).toLocaleString("en-NP")}`;

export function SellerWallet() {
  const [data, setData] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    const next = await accountApi<Wallet>("/api/v1/wallet");
    setData(next);
    if (!amount) {
      const available = Number(next.wallet?.available_balance || 0);
      if (available > 0) setAmount(String(available));
    }
  }

  useEffect(() => {
    load().catch((err) => setNotice(err instanceof Error ? err.message : "Could not load wallet"));
  }, []);

  if (!data) return <p className="text-[14px] text-[#6b7587]">Loading wallet…</p>;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Available", money(data.wallet?.available_balance ?? 0)],
          ["In escrow", money(data.wallet?.pending_balance ?? 0)],
          ["Lifetime", money(data.wallet?.lifetime_earnings ?? 0)],
        ].map(([labelText, value]) => (
          <div key={labelText} className="rounded-2xl bg-[#f4f8fd] p-4">
            <p className="text-[12px] text-[#7a8496]">{labelText}</p>
            <p className="mt-1 text-[18px] font-extrabold text-[#0f1c3f]">{value}</p>
          </div>
        ))}
      </div>
      {notice ? <p className="text-[13px] text-[#3665f3]">{notice}</p> : null}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await accountApi("/api/v1/wallet/payouts", { method: "POST", body: JSON.stringify({ amount: Number(amount) }) });
            setNotice("Payout requested. Staff will approve it from Admin → Payouts.");
            await load();
          } catch (err) {
            setNotice(err instanceof Error ? err.message : "Could not request payout");
          }
        }}
      >
        <p className="self-center text-[12px] text-[#8a94a6]">Uses your available balance. Bank details must be on file.</p>
        <input value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 w-32 rounded-full border px-4" />
        <button className="h-10 rounded-full bg-[#3665f3] px-5 text-[14px] font-semibold text-white">Request payout</button>
      </form>
      {data.accounts.some((row) => !bankDetailsError(row.details)) ? null : (
        <p className="rounded-xl bg-[#fff5f5] px-4 py-3 text-[13.5px] text-[#b42318]">
          Add bank details before you request a payout. The same form is on Account → Payment.
        </p>
      )}
      <BankDetailsForm />

      <div>
        <h3 className="text-[15px] font-bold text-[#0f1c3f]">Payouts</h3>
        <ul className="mt-2 space-y-2 text-[13px]">
          {data.payouts.map((p) => (
            <li key={p.public_id} className="rounded-xl border px-3 py-2">
              {money(p.amount)} · {p.method} · {p.status}
            </li>
          ))}
          {data.payouts.length === 0 ? <li className="text-[#8a94a6]">No payouts yet.</li> : null}
        </ul>
      </div>

      <div>
        <h3 className="text-[15px] font-bold text-[#0f1c3f]">Fee invoices</h3>
        <ul className="mt-2 space-y-2 text-[13px]">
          {data.invoices.map((inv) => (
            <li key={inv.order_number} className="rounded-xl border px-3 py-2">
              {inv.order_number} · net {money(inv.net_to_seller)} · fee {money(inv.commission)}
            </li>
          ))}
          {data.invoices.length === 0 ? <li className="text-[#8a94a6]">Invoices appear after escrow is released.</li> : null}
        </ul>
      </div>
    </div>
  );
}
