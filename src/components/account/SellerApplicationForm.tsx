"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  companyRegError,
  docNumberError,
  panError,
  sanitizeCompanyReg,
  sanitizeDocNumber,
  sanitizePan,
  sanitizeVat,
  vatError,
} from "@/lib/kyc-docs";

export type KycDraft = {
  sellerType: string;
  fullName: string;
  legalName: string;
  pan: string;
  docType: string;
  docNumber: string;
  companyRegNumber: string;
  vatNumber: string;
};

const inputClass =
  "h-12 w-full rounded-xl border border-[#d9e2ef] bg-white px-4 text-[16px] text-[#0f1c3f] outline-none transition placeholder:text-[#9aa6b8] hover:border-[#c2cfe2] focus:border-[#3665f3] focus:ring-4 focus:ring-[#3665f3]/10 sm:text-[15px]";

function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-[#0f1c3f]">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-[12px] leading-snug text-[#b42318]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[12px] leading-snug text-[#8a94a6]">{hint}</p>
      ) : null}
    </div>
  );
}

function Step({ n, title, sub }: { n: number; title: string; sub?: string }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0f1c3f] text-[12px] font-bold text-white">{n}</span>
      <div>
        <h3 className="text-[15px] font-bold leading-6 text-[#0f1c3f]">{title}</h3>
        {sub ? <p className="text-[12.5px] leading-snug text-[#6b7587]">{sub}</p> : null}
      </div>
    </div>
  );
}

export function FileDrop({
  name,
  label,
  hint,
  required = true,
  accept = "image/*",
}: {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  accept?: string;
}) {
  const [file, setFile] = useState<{ name: string; size: number; url: string | null } | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  function onPick(picked: File | undefined) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    if (!picked) {
      setFile(null);
      return;
    }
    const url = picked.type.startsWith("image/") ? URL.createObjectURL(picked) : null;
    urlRef.current = url;
    setFile({ name: picked.name, size: picked.size, url });
  }

  const id = `upload-${name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-[#0f1c3f]">
        {label}
      </label>
      <label
        htmlFor={id}
        className="group flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border border-[#d9e2ef] bg-white px-3 py-2 transition hover:border-[#c2cfe2] focus-within:border-[#3665f3] focus-within:ring-4 focus-within:ring-[#3665f3]/10"
      >
        <input id={id} name={name} type="file" accept={accept} required={required} className="sr-only" onChange={(e) => onPick(e.target.files?.[0])} />
        {file?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.url} alt="" className="h-10 w-14 shrink-0 rounded-md border border-[#dbe6f5] bg-white object-cover" />
        ) : null}
        <span className="min-w-0 flex-1 pl-1">
          <span className={`block truncate text-[14px] ${file ? "font-semibold text-[#0f1c3f]" : "text-[#9aa6b8]"}`}>
            {file ? file.name : "No file chosen"}
          </span>
          {file ? <span className="block text-[12px] text-[#6b7587]">{(file.size / 1024 / 1024).toFixed(2)} MB</span> : null}
        </span>
        <span className="shrink-0 rounded-full bg-[#0f1c3f] px-4 py-2 text-[13px] font-semibold text-white transition group-hover:bg-[#1b2e5c]">
          {file ? "Replace" : "Choose file"}
        </span>
      </label>
      {hint ? <p className="mt-1.5 text-[12px] leading-snug text-[#8a94a6]">{hint}</p> : null}
    </div>
  );
}

export function SellerApplicationForm({
  draft,
  onChange,
  onSubmit,
  onCancel,
}: {
  draft: KycDraft;
  onChange: (next: KycDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const business = draft.sellerType === "business";
  const docType = draft.docType === "passport" || draft.docType === "nid" ? draft.docType : "citizenship";
  const twoSided = docType !== "passport";
  const docNumberLabel =
    docType === "nid"
      ? "National ID number"
      : docType === "passport"
        ? "Passport number"
        : "Citizenship number";
  const docNumberPlaceholder =
    docType === "nid" ? "e.g. 12345678901" : docType === "passport" ? "e.g. PA1234567" : "e.g. 04 or 19516";
  const docNumberHint =
    docType === "nid"
      ? "10 to 13 digits from the National ID card. This is not your PAN or citizenship number."
      : docType === "passport"
        ? "Nepal passport: 1-2 letters then 6-7 digits."
        : "Digits only, as printed on the certificate. Any length is accepted.";
  const frontLabel =
    docType === "nid" ? "National ID front" : docType === "passport" ? "Passport photo page" : "Citizenship front";
  const backLabel = docType === "nid" ? "National ID back" : "Citizenship back";
  const docNumberName =
    docType === "nid" ? "nationalIdNumber" : docType === "passport" ? "passportNumber" : "citizenshipNumber";
  const panIssue = panError(draft.pan);
  const docIssue = docNumberError(docType, draft.docNumber);
  const companyIssue = business ? companyRegError(draft.companyRegNumber) : "";
  const vatIssue = business ? vatError(draft.vatNumber) : "";
  const set = (patch: Partial<KycDraft>) => onChange({ ...draft, ...patch });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowErrors(true);
    if (panIssue || docIssue || companyIssue || vatIssue) return;
    setBusy(true);
    try {
      await onSubmit(event);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-7">
      <p className="rounded-2xl bg-[#eef3fa] px-4 py-3 text-[13.5px] leading-relaxed text-[#3a4a66]">
        Account type is locked from signup:{" "}
        <strong className="text-[#0f1c3f]">{business ? "Business (seller)" : "Personal"}</strong>
        {business
          ? ". Complete verification to start listing."
          : ". Apply as an individual seller with the name on your ID."}
      </p>

      <section>
        <Step n={1} title="Your details" sub="Use the name exactly as it appears on your ID." />
        <div className="grid gap-4 sm:grid-cols-2">
          {business ? (
            <Field label="Business legal name" htmlFor="kyc-legal">
              <input id="kyc-legal" value={draft.legalName} onChange={(e) => set({ legalName: e.target.value })} placeholder="e.g. Himalayan Traders Pvt. Ltd." required autoComplete="organization" className={inputClass} />
            </Field>
          ) : (
            <Field label="Full name" htmlFor="kyc-name">
              <input id="kyc-name" value={draft.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="e.g. Raju Shrestha" required autoComplete="name" className={inputClass} />
            </Field>
          )}
          <Field
            label="PAN/VAT number"
            htmlFor="kyc-pan"
            hint={
              business
                ? "9-digit PAN/VAT from IRD. Filling this also fills the VAT number in company registration."
                : "9-digit PAN/VAT from IRD."
            }
            error={showErrors ? panIssue : ""}
          >
            <input
              id="kyc-pan"
              name="panNumber"
              value={draft.pan}
              onChange={(e) => {
                const digits = sanitizePan(e.target.value);
                set({ pan: digits, vatNumber: digits });
              }}
              placeholder="e.g. 123456789"
              required
              inputMode="numeric"
              autoComplete="off"
              maxLength={9}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      {/* 3. identity */}
      <section>
        <Step n={2} title="Identity verification" sub="Photos must be clear, uncropped and readable." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ID type" htmlFor="kyc-doctype">
            <div className="relative">
              <select
                id="kyc-doctype"
                value={docType}
                onChange={(e) => set({ docType: e.target.value, docNumber: "" })}
                className={`${inputClass} appearance-none pr-10`}
              >
                <option value="citizenship">Nepali Citizenship</option>
                <option value="nid">National ID card</option>
                <option value="passport">Passport</option>
              </select>
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6b7587" strokeWidth="2.4" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"><path d="m6 9 6 6 6-6" /></svg>
            </div>
          </Field>
          <Field label={docNumberLabel} htmlFor="kyc-docnum" hint={docNumberHint} error={showErrors ? docIssue : ""}>
            <input
              id="kyc-docnum"
              name={docNumberName}
              value={draft.docNumber}
              onChange={(e) => set({ docNumber: sanitizeDocNumber(docType, e.target.value) })}
              placeholder={docNumberPlaceholder}
              required
              inputMode={docType === "passport" ? "text" : "numeric"}
              autoComplete="off"
              maxLength={docType === "nid" ? 13 : docType === "passport" ? 9 : 20}
              className={inputClass}
            />
          </Field>
          <FileDrop
            name="front"
            label={frontLabel}
            accept="image/*"
            hint="Any image size. JPG, PNG, WEBP or HEIC. Clear and uncropped."
          />
          {twoSided ? (
            <FileDrop
              name="back"
              label={backLabel}
              accept="image/*"
              hint="Any image size. JPG, PNG, WEBP or HEIC. Clear and uncropped."
            />
          ) : null}
        </div>
      </section>

      {business ? (
        <section>
          <Step n={3} title="Company registration" sub="Upload the company registration and VAT certificates." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Company registration number"
              htmlFor="kyc-company-reg"
              hint="As printed on the Office of Company Registrar certificate."
              error={showErrors ? companyIssue : ""}
            >
              <input
                id="kyc-company-reg"
                value={draft.companyRegNumber}
                onChange={(e) => set({ companyRegNumber: sanitizeCompanyReg(e.target.value) })}
                placeholder="e.g. 12345/067/068"
                required
                autoComplete="off"
                className={inputClass}
              />
            </Field>
            <FileDrop
              name="companyReg"
              label="Company registration certificate"
              accept="image/*"
              hint="Photo of the registration certificate. JPG, PNG, WEBP or HEIC."
            />
            <Field
              label="PAN/VAT number"
              htmlFor="kyc-vat"
              hint="Same 9-digit number as PAN/VAT above. Changing either field updates both."
              error={showErrors ? vatIssue : ""}
            >
              <input
                id="kyc-vat"
                name="vatNumber"
                value={draft.vatNumber}
                onChange={(e) => {
                  const digits = sanitizeVat(e.target.value);
                  set({ vatNumber: digits, pan: digits });
                }}
                placeholder="e.g. 123456789"
                required
                inputMode="numeric"
                autoComplete="off"
                maxLength={9}
                className={inputClass}
              />
            </Field>
            <FileDrop
              name="vatCert"
              label="VAT certificate"
              accept="image/*"
              hint="Photo of the VAT certificate. JPG, PNG, WEBP or HEIC."
            />
          </div>
        </section>
      ) : null}

      <p className="rounded-xl bg-[#f4f8ff] px-4 py-3 text-[12.5px] leading-relaxed text-[#4b5873]">
        Your documents are stored securely and only used to verify your identity. We review applications within 1–3 business days and email you the result.
      </p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onCancel}
          className="h-12 rounded-full px-6 text-[14.5px] font-semibold text-[#5b6780] transition hover:bg-[#f0f4fa] sm:h-11"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="h-12 flex-1 rounded-full bg-[#3665f3] px-8 text-[15px] font-semibold text-white shadow-[0_10px_22px_-10px_rgba(54,101,243,0.9)] transition hover:bg-[#2953c6] disabled:opacity-60 sm:h-11 sm:flex-none"
        >
          {busy ? "Submitting…" : "Submit application"}
        </button>
      </div>
    </form>
  );
}
