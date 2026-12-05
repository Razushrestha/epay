"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { accountApi, getToken } from "@/lib/account-api";
import { money } from "@/components/commerce/BuyShell";
import BrandLogo from "@/components/BrandLogo";

type OrderItem = { title: string; quantity: number; price: number; subtotal?: number };

type InvoiceOrder = {
  order_number: string;
  total_amount: number;
  subtotal?: number;
  shipping_amount?: number;
  created_at: string;
  shipping_name: string | null;
  shipping_phone?: string | null;
  shipping_address_line1?: string | null;
  shipping_address_line2?: string | null;
  shipping_city?: string | null;
  shipping_state?: string | null;
  shipping_postal_code?: string | null;
  shipping_country?: string | null;
  items: OrderItem[];
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function addressLines(order: InvoiceOrder) {
  return [
    order.shipping_address_line1,
    order.shipping_address_line2,
    [order.shipping_city, order.shipping_state, order.shipping_postal_code].filter(Boolean).join(", "),
    order.shipping_country || "Nepal",
  ].filter((line) => String(line || "").trim());
}

export default function InvoicePage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<{
    order: InvoiceOrder;
    fees: { commission: number; final_value_fee: number; insertion_fee: number; processing_fee: number; net_to_seller: number } | null;
    invoiceNumber: string;
    pdf_base64?: string;
  } | null>(null);

  useEffect(() => {
    if (!getToken()) {
      window.location.href = `/login?redirect=/orders/${params.id}/invoice`;
      return;
    }
    accountApi<NonNullable<typeof data>>(`/api/v1/orders/${params.id}/invoice`).then(setData).catch(() => undefined);
  }, [params.id]);

  if (!data) {
    return <main className="page-shell py-16 text-[14px] text-[#6b7587]">Loading invoice…</main>;
  }

  const items = (data.order.items || []).filter(Boolean);
  const shipping = Number(data.order.shipping_amount || 0);
  const subtotal =
    items.reduce((sum, item) => sum + Number(item.subtotal != null ? item.subtotal : Number(item.price || 0) * Number(item.quantity || 1)), 0) ||
    Number(data.order.subtotal || 0);

  return (
    <div className="min-h-screen bg-[#eef2f6] print:bg-white">
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-0 sm:py-10 print:max-w-none print:p-0">
        <p className="mb-4 text-[12.5px] text-[#98a2b3] print:hidden">
          <Link href="/" className="hover:underline">
            Home
          </Link>
          <span className="mx-1.5">›</span>
          <Link href="/orders" className="hover:underline">
            Orders
          </Link>
          <span className="mx-1.5">›</span>
          <Link href={`/orders/${params.id}`} className="hover:underline">
            {data.order.order_number}
          </Link>
          <span className="mx-1.5">›</span>
          <span className="text-[#667085]">Invoice</span>
        </p>

        <div className="overflow-hidden rounded-[24px] border border-[#e4ebf3] bg-white shadow-[0_18px_40px_-28px_rgba(15,28,63,0.35)] print:rounded-none print:border-0 print:shadow-none">
          <div className="flex items-start justify-between gap-4 bg-[#0f3d4c] px-6 py-6 text-white sm:px-10">
            <div>
              <BrandLogo className="h-10 brightness-0 invert" />
              <p className="mt-3 text-[12px] text-white/70">Kathmandu, Nepal</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">Invoice</p>
              <p className="mt-1 text-[20px] font-extrabold">{data.invoiceNumber}</p>
              <div className="mt-3 flex justify-end gap-2 print:hidden">
                <button type="button" onClick={() => window.print()} className="nexlo-btn nexlo-btn-blue">
                  Print
                </button>
                {data.pdf_base64 ? (
                  <button
                    type="button"
                    className="nexlo-btn bg-white text-[#0f3d4c]"
                    onClick={() => {
                      const bytes = Uint8Array.from(atob(data.pdf_base64 || ""), (c) => c.charCodeAt(0));
                      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${data.invoiceNumber}.pdf`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Download PDF
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-b border-[#eef2f7] px-6 py-5 sm:grid-cols-3 sm:px-10">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a94a6]">Invoice number</p>
              <p className="mt-1 text-[14px] font-bold text-[#0f1c3f]">{data.invoiceNumber}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a94a6]">Date</p>
              <p className="mt-1 text-[14px] font-bold text-[#0f1c3f]">{formatDate(data.order.created_at)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a94a6]">Order</p>
              <p className="mt-1 text-[14px] font-bold text-[#0f1c3f]">{data.order.order_number}</p>
            </div>
          </div>

          <div className="grid gap-6 px-6 py-6 sm:grid-cols-2 sm:px-10">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a94a6]">Bill to</p>
              <p className="mt-1 text-[16px] font-extrabold text-[#0f1c3f]">{data.order.shipping_name || "Customer"}</p>
              <div className="mt-1 space-y-0.5 text-[13.5px] leading-relaxed text-[#5b6780]">
                {addressLines(data.order).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {data.order.shipping_phone ? <p>{data.order.shipping_phone}</p> : null}
              </div>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a94a6]">From</p>
              <p className="mt-1 text-[16px] font-extrabold text-[#0f1c3f]">MeroAuction</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#5b6780]">Kathmandu, Nepal</p>
            </div>
          </div>

          <div className="px-6 pb-8 sm:px-10">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="bg-[#0f3d4c] text-white">
                  <th className="rounded-l-xl px-4 py-3 text-[11px] font-semibold uppercase tracking-wide">Item</th>
                  <th className="px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Qty</th>
                  <th className="px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Unit price</th>
                  <th className="rounded-r-xl px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => {
                  const qty = Number(item.quantity || 1);
                  const unit = Number(item.price || 0);
                  const amount = Number(item.subtotal != null ? item.subtotal : unit * qty);
                  return (
                    <tr key={i} className="border-b border-[#eef2f7] text-[#0f1c3f]">
                      <td className="px-4 py-3.5 font-semibold">{item.title}</td>
                      <td className="px-3 py-3.5">{qty}</td>
                      <td className="px-3 py-3.5">{money(unit)}</td>
                      <td className="px-4 py-3.5 text-right font-bold">{money(amount)}</td>
                    </tr>
                  );
                })}
                {shipping > 0 ? (
                  <tr className="border-b border-[#eef2f7] text-[#0f1c3f]">
                    <td className="px-4 py-3.5">Delivery across Nepal</td>
                    <td className="px-3 py-3.5">1</td>
                    <td className="px-3 py-3.5">{money(shipping)}</td>
                    <td className="px-4 py-3.5 text-right font-bold">{money(shipping)}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>

            <div className="mt-6 ml-auto w-full max-w-[280px] rounded-2xl bg-[#f4f8fd] p-4">
              <div className="flex justify-between text-[13px] text-[#5b6780]">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </div>
              <div className="mt-1.5 flex justify-between text-[13px] text-[#5b6780]">
                <span>Shipping</span>
                <span>{money(shipping)}</span>
              </div>
              <div className="mt-3 flex justify-between border-t border-[#dbe7f2] pt-3 text-[16px] font-extrabold text-[#0f1c3f]">
                <span>Total</span>
                <span>{money(data.order.total_amount)}</span>
              </div>
            </div>

            {data.fees ? (
              <div className="mt-6 rounded-2xl border border-[#e7eef6] p-4 text-[13px] text-[#5b6780]">
                <p className="font-semibold text-[#0f1c3f]">Seller fees (not charged to buyer)</p>
                <p className="mt-1">Commission {money(data.fees.commission)}</p>
                <p>Final value fee {money(data.fees.final_value_fee)}</p>
                <p>Processing {money(data.fees.processing_fee)}</p>
                <p className="mt-1 font-semibold text-[#0f1c3f]">Net to seller {money(data.fees.net_to_seller)}</p>
              </div>
            ) : null}

            <p className="mt-8 text-[12px] text-[#8a94a6]">
              Funds stay in escrow until delivery is confirmed. VAT invoice for Nepal marketplace sales.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
