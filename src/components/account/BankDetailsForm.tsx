"use client";

import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import {
  NEPAL_BANKS,
  accountNumberError,
  bankDetailsError,
  bankNameError,
  emptyBankDetails,
  holderNameError,
  parseBankDetails,
  sanitizeAccountNumber,
  type BankDetails,
} from "@/lib/bank-details";

type WalletAccount = { details?: unknown; is_default?: boolean };

const field = "h-10 w-full rounded-full border border-[#d9e2ef] bg-white px-4 text-[14px] text-[#0f1c3f]";

export function BankDetailsForm({ onSaved }: { onSaved?: () => void }) {
  const [form, setForm] = useState<BankDetails>(emptyBankDetails());
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function load() {
    const body = await accountApi<{ accounts?: WalletAccount[] }>("/api/v1/wallet");
    const row = body.accounts?.find((item) => item.is_default) || body.accounts?.[0];
    if (!row) return;
    const details = parseBankDetails(row.details);
    setForm(details);
    setSaved(!bankDetailsError(details));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  const holderIssue = holderNameError(form.holderName);
  const bankIssue = bankNameError(form.bankName);
  const accountIssue = accountNumberError(form.accountNumber);

  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        setError(null);
        const issue = bankDetailsError(form);
        if (issue) {
          setError(issue);
          return;
        }
        setBusy(true);
        try {
          await accountApi("/api/v1/wallet/accounts", {
            method: "POST",
            body: JSON.stringify({
              method: "bank",
              label: form.bankName,
              details: form,
              isDefault: true,
            }),
          });
          setSaved(true);
          setNotice("Bank details saved.");
          await load();
          onSaved?.();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not save bank details");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <p className="text-[16px] font-bold text-[#0f1c3f]">Bank account</p>
        <p className="mt-1 text-[13px] text-[#6b7587]">
          Required for personal and seller accounts. We use this for refunds and seller payouts.
        </p>
      </div>
      {saved ? <p className="text-[13px] font-medium text-[#0d9488]">Bank details on file.</p> : null}
      {notice ? <p className="text-[13px] text-[#3665f3]">{notice}</p> : null}
      {error && error !== holderIssue && error !== bankIssue && error !== accountIssue ? (
        <p className="text-[13px] text-[#b42318]">{error}</p>
      ) : null}
      <input
        value={form.holderName}
        onChange={(e) => setForm({ ...form, holderName: e.target.value })}
        placeholder="Account holder name"
        aria-label="Account holder name"
        className={field}
      />
      {tried && holderIssue ? <p className="px-1 text-[12.5px] text-[#b42318]">{holderIssue}</p> : null}
      <select
        value={form.bankName}
        onChange={(e) => setForm({ ...form, bankName: e.target.value })}
        aria-label="Choose a bank"
        className={field}
      >
        <option value="">Choose a bank</option>
        {NEPAL_BANKS.map((bank) => (
          <option key={bank} value={bank}>
            {bank}
          </option>
        ))}
      </select>
      {tried && bankIssue ? <p className="px-1 text-[12.5px] text-[#b42318]">{bankIssue}</p> : null}
      <input
        value={form.accountNumber}
        onChange={(e) => setForm({ ...form, accountNumber: sanitizeAccountNumber(e.target.value) })}
        placeholder="Account number"
        aria-label="Account number"
        inputMode="numeric"
        className={field}
      />
      {tried && accountIssue ? <p className="px-1 text-[12.5px] text-[#b42318]">{accountIssue}</p> : null}
      <input
        value={form.branch}
        onChange={(e) => setForm({ ...form, branch: e.target.value })}
        placeholder="Branch (optional)"
        aria-label="Branch"
        className={field}
      />
      <button type="submit" disabled={busy} className="h-10 rounded-full bg-[#3665f3] px-5 text-[14px] font-semibold text-white disabled:opacity-60">
        {busy ? "Saving..." : "Save bank details"}
      </button>
    </form>
  );
}
