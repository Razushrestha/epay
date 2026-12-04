"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { StatusPill, when } from "@/components/admin/admin-ui";
import { googleMapsSearchUrl, googleMapsUrl, osmEmbedUrl } from "@/lib/nepal-address";

type Kyc = {
  public_id: string;
  applicationId: string;
  doc_type: string;
  doc_number?: string | null;
  doc_number_hidden?: boolean;
  status: string;
  statusLabel: string;
  rejection_reason: string | null;
  email: string;
  phone?: string | null;
  username?: string | null;
  account_type?: string | null;
  user_status?: string | null;
  user_id?: string;
  display_name: string | null;
  first_name?: string | null;
  last_name?: string | null;
  legal_name?: string | null;
  country?: string | null;
  website?: string | null;
  pan?: string | null;
  companyRegNumber?: string | null;
  vatNumber?: string | null;
  bank?: {
    holderName?: string | null;
    bankName?: string | null;
    accountNumber?: string | null;
    branch?: string | null;
  } | null;
  is_seller: boolean;
  created_at: string;
  reviewed_at?: string | null;
  address?: {
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    region?: string | null;
    postalCode?: string | null;
    country?: string | null;
    label?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    accuracy?: number | null;
  } | null;
  files?: { front?: string; back?: string; selfie?: string; companyReg?: string; vatCert?: string };
};

function docLabel(type: string) {
  if (type === "passport") return "Passport";
  if (type === "nid") return "National ID";
  return "Nepali Citizenship";
}

function docNumberLabel(type: string) {
  if (type === "passport") return "Passport number";
  if (type === "nid") return "National ID number";
  return "Citizenship number";
}

function accountTypeLabel(type: string | null | undefined) {
  if (type === "business") return "Business";
  if (type === "individual") return "Individual";
  return type || "Not set";
}

function show(value: string | null | undefined) {
  const trimmed = String(value ?? "").trim();
  return trimmed || "Not provided";
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#e7eef6] bg-[#f8fbff] px-4 py-3">
      <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b7587]">{label}</dt>
      <dd className="mt-1 break-all text-[15px] font-semibold text-[#0f1c3f]">{value}</dd>
    </div>
  );
}

function FileCard({
  title,
  src,
  alt,
}: {
  title: string;
  src?: string;
  alt: string;
}) {
  return (
    <figure className="rounded-2xl border border-[#e7eef6] p-3">
      <figcaption className="mb-2 text-[13px] font-semibold text-[#0f1c3f]">{title}</figcaption>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="max-h-[420px] w-full rounded-xl bg-[#f4f8fd] object-contain" />
      ) : (
        <p className="rounded-xl bg-[#f4f8fd] px-3 py-8 text-center text-[13px] text-[#8a94a6]">Not uploaded</p>
      )}
    </figure>
  );
}

function pinLabel(address: Kyc["address"]) {
  if (address?.latitude != null && address?.longitude != null) {
    return `${address.latitude}, ${address.longitude}`;
  }
  return "";
}

function SellerMapCard({ address }: { address: Kyc["address"] }) {
  const lat = address?.latitude;
  const lng = address?.longitude;
  const embed = lat != null && lng != null ? osmEmbedUrl(lat, lng) : "";
  const maps = lat != null && lng != null ? googleMapsUrl(lat, lng) : googleMapsSearchUrl(address?.label);
  return (
    <figure className="rounded-2xl border border-[#e7eef6] p-3">
      <figcaption className="mb-2 text-[13px] font-semibold text-[#0f1c3f]">Seller location</figcaption>
      {address?.label ? <p className="mb-2 text-[13px] leading-5 text-[#3a4a66]">{address.label}</p> : null}
      {embed ? (
        <iframe
          title="Seller map"
          src={embed}
          className="h-[280px] w-full rounded-xl border-0 bg-[#e8eef5]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <p className="rounded-xl bg-[#f4f8fd] px-3 py-8 text-center text-[13px] text-[#8a94a6]">
          No address or map pin on file. Saved under Account → Addresses or a listing location.
        </p>
      )}
      {maps ? (
        <a
          href={maps}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-[13px] font-semibold text-[#3665f3] hover:underline"
        >
          Open in Google Maps
        </a>
      ) : null}
    </figure>
  );
}

export default function AdminKycDetailPage() {
  const pathname = usePathname();
  const router = useRouter();
  const id = pathname.split("/").filter(Boolean).pop() || "";
  const [item, setItem] = useState<Kyc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  async function load() {
    if (!id) throw new Error("Missing application id");
    const body = await accountApi<{ data: Kyc }>(`/api/v1/admin/kyc/${id}`);
    setItem(body.data);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Could not load application"));
  }, [id]);

  async function decide(decision: "approved" | "rejected", reason?: string) {
    if (!item) return;
    setError(null);
    setBusy(true);
    try {
      const body = await accountApi<{ data: { statusLabel: string; isSeller?: boolean } }>(`/api/v1/admin/kyc/${item.public_id}`, {
        method: "POST",
        body: JSON.stringify({ decision, reason }),
      });
      setRejectOpen(false);
      setNotice(
        decision === "approved"
          ? `${body.data.statusLabel}. This account is now a Seller and can use the /sell/create wizard.`
          : `${body.data.statusLabel}. The seller can re-upload clearer photos.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update application");
    } finally {
      setBusy(false);
    }
  }

  if (!item && !error) {
    return <p className="text-[14px] text-[#6b7587]">Loading application…</p>;
  }

  const idNumber = item?.doc_number_hidden
    ? "Stored, but this server cannot decrypt it"
    : show(item?.doc_number);

  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin/kyc" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
          ← KYC queue
        </Link>
        <h1 className="mt-2 text-[26px] font-extrabold text-[#0f1c3f]">KYC application</h1>
        <p className="font-mono text-[13px] text-[#6b7587]">KYC Application ID {item?.applicationId || id}</p>
      </div>
      {error ? <p className="nexlo-alert nexlo-alert-error">{error}</p> : null}
      {notice ? <p className="nexlo-alert nexlo-alert-info">{notice}</p> : null}

      {item ? (
        <>
          <section className="nexlo-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[18px] font-extrabold text-[#0f1c3f]">{item.legal_name || item.display_name || item.email}</p>
                <p className="mt-1 text-[13px] text-[#6b7587]">{item.email}</p>
                <p className="mt-1 text-[13px] text-[#6b7587]">Submitted {when(item.created_at)}</p>
              </div>
              <StatusPill status={item.statusLabel || item.status} />
            </div>
            {item.status === "pending" ? (
              rejectOpen ? (
                <form
                  className="mt-4 grid max-w-[560px] gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!rejectReason.trim()) {
                      setError("Enter a rejection reason.");
                      return;
                    }
                    void decide("rejected", rejectReason.trim());
                  }}
                >
                  <label className="text-[13px] font-semibold text-[#0f1c3f]">
                    Rejection Reason
                    <textarea
                      aria-label="Rejection Reason"
                      required
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      rows={3}
                      className="mt-1 w-full rounded-2xl border border-[#e7eef6] px-4 py-3 text-[14px] text-[#0f1c3f] outline-none focus:border-[#3665f3]"
                      placeholder="Document image unreadable, please re-upload clear photos"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy} className="h-10 rounded-full bg-[#e5484d] px-5 text-[14px] font-semibold text-white disabled:opacity-60">
                      Submit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="h-10 rounded-full px-4 text-[14px] text-[#5b6780]"
                      onClick={() => setRejectOpen(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="nexlo-btn h-10 rounded-full bg-[#12a37e] px-5 text-[14px] font-semibold text-white disabled:opacity-60"
                    onClick={() => decide("approved")}
                  >
                    Approve Application
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="h-10 rounded-full border border-[#f5c2c7] px-5 text-[14px] font-semibold text-[#e5484d] disabled:opacity-60"
                    onClick={() => {
                      setRejectReason("");
                      setRejectOpen(true);
                    }}
                  >
                    Reject Application
                  </button>
                </div>
              )
            ) : (
              <p className="mt-4 text-[14px] text-[#0f1c3f]">
                {item.status === "approved"
                  ? "Seller access is on. This member can list items in the create wizard."
                  : item.rejection_reason
                    ? `Requires Additional Documents: ${item.rejection_reason}`
                    : "Requires Additional Documents."}
              </p>
            )}
          </section>

          <section className="nexlo-card p-5">
            <h2 className="text-[16px] font-extrabold text-[#0f1c3f]">Submitted details</h2>
            <p className="mt-1 text-[13px] text-[#6b7587]">Everything the seller entered on the KYC form, plus account fields used for review.</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <Detail label="Legal / business name" value={show(item.legal_name)} />
              <Detail label="Full name" value={show(item.display_name)} />
              <Detail label="First name" value={show(item.first_name)} />
              <Detail label="Last name" value={show(item.last_name)} />
              <Detail label="Account type" value={accountTypeLabel(item.account_type)} />
              <Detail label="Username" value={show(item.username)} />
              <Detail label="Email" value={show(item.email)} />
              <Detail label="Phone" value={show(item.phone)} />
              <Detail label="Country" value={show(item.country)} />
              <Detail label="Seller location" value={show(item.address?.label)} />
              <Detail label="Street" value={show(item.address?.line1)} />
              <Detail label="Landmark" value={show(item.address?.line2)} />
              <Detail label="City" value={show(item.address?.city)} />
              <Detail label="Ward / region" value={show(item.address?.region)} />
              <Detail label="Postal code" value={show(item.address?.postalCode)} />
              <Detail label="Address country" value={show(item.address?.country)} />
              <Detail label="Map pin" value={show(pinLabel(item.address))} />
              <Detail label="Website" value={show(item.website)} />
              <Detail label="PAN / VAT number" value={show(item.pan)} />
              <Detail label="VAT number" value={show(item.vatNumber)} />
              <Detail label="Company registration number" value={show(item.companyRegNumber)} />
              <Detail label="ID type" value={docLabel(item.doc_type)} />
              <Detail label={docNumberLabel(item.doc_type)} value={idNumber} />
              <Detail label="User ID" value={show(item.user_id)} />
              <Detail label="Account status" value={show(item.user_status)} />
              <Detail label="Already a seller" value={item.is_seller ? "Yes" : "No"} />
              <Detail label="Submitted" value={when(item.created_at)} />
              <Detail label="Reviewed" value={item.reviewed_at ? when(item.reviewed_at) : "Not reviewed"} />
            </dl>
          </section>

          <section className="nexlo-card p-5">
            <h2 className="text-[16px] font-extrabold text-[#0f1c3f]">Bank details</h2>
            <p className="mt-1 text-[13px] text-[#6b7587]">
              Nepal bank account on file for refunds and seller payouts. This is saved on Account → Payment.
            </p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <Detail label="Account holder name" value={show(item.bank?.holderName)} />
              <Detail label="Bank" value={show(item.bank?.bankName)} />
              <Detail label="Account number" value={show(item.bank?.accountNumber)} />
              <Detail label="Branch" value={show(item.bank?.branch)} />
            </dl>
          </section>

          <section className="nexlo-card p-5">
            <h2 className="text-[16px] font-extrabold text-[#0f1c3f]">Identity documents</h2>
            <p className="mt-1 text-[13px] text-[#6b7587]">Inspect every uploaded file before you approve.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FileCard
                title={item.doc_type === "passport" ? "Passport" : item.doc_type === "nid" ? "National ID (Front)" : "Citizenship (Front)"}
                src={item.files?.front}
                alt="ID front"
              />
              {item.doc_type !== "passport" ? (
                <FileCard
                  title={item.doc_type === "nid" ? "National ID (Back)" : "Citizenship (Back)"}
                  src={item.files?.back}
                  alt="ID back"
                />
              ) : null}
              <FileCard title="Address proof" src={item.files?.selfie} alt="Address proof" />
              <SellerMapCard address={item.address} />
              <FileCard
                title={`Company registration${item.companyRegNumber ? ` (${item.companyRegNumber})` : ""}`}
                src={item.files?.companyReg}
                alt="Company registration certificate"
              />
              <FileCard
                title={`VAT certificate${item.vatNumber ? ` (${item.vatNumber})` : ""}`}
                src={item.files?.vatCert}
                alt="VAT certificate"
              />
            </div>
          </section>
        </>
      ) : null}

      {item?.status === "approved" ? (
        <button type="button" className="nexlo-btn nexlo-btn-blue" onClick={() => router.push("/admin/kyc")}>
          Back to queue
        </button>
      ) : null}
    </div>
  );
}
