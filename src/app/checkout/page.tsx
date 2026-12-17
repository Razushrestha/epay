"use client";

import { useState, useEffect, useRef } from "react";
import { accountApi, apiUnreachableMessage } from "@/lib/account-api";
import {
  calculateCheckout,
  createCheckoutOrder,
  initiatePayment,
  loadCartBundle,
  reserveCheckout,
  syncLocalCartToServer,
  validateCart,
} from "@/lib/commerce";
import { useRouter } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { PageHero } from "@/components/ui/PageHero";
import { handleGetpayInitiate } from "@/lib/getpay-client";
import { googleMapsUrl } from "@/lib/nepal-address";

interface Address {
  public_id: string;
  full_name: string;
  phone?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postal_code?: string | null;
  country: string;
  is_default_shipping: boolean;
  is_default_billing?: boolean;
}

function checkoutNotice(reason: string | null, cancelled: boolean) {
  const raw = (reason || "").trim();
  if (/failed to fetch|networkerror|load failed|network request/i.test(raw)) {
    return "The bank payment form could not load. You were not charged. Add a shipping address if you need one, then tap Pay Now again.";
  }
  if (/validate merchant/i.test(raw)) {
    return "The bank could not verify this site as the registered merchant. Pay on https://meroauction.com and try Pay Now again. You were not charged.";
  }
  if (raw) return raw;
  if (cancelled) {
    return "The bank card form closed before payment finished. Pay on https://meroauction.com. You were not charged.";
  }
  return "Payment did not finish. You were not charged. Tap Pay Now to try again.";
}

export default function CheckoutPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [totals, setTotals] = useState({
    subtotal: "0",
    discount: "0",
    shipping: "0",
    tax: "0",
    donation: "0",
    total: "0",
  });
  const [error, setError] = useState<string | null>(null);
  const [cartEmpty, setCartEmpty] = useState(false);
  const [ready, setReady] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const couponSectionRef = useRef<HTMLElement | null>(null);
  const [payNotice, setPayNotice] = useState<string | null>(null);
  const [buyerNotes, setBuyerNotes] = useState("");
  const [donate, setDonate] = useState(false);
  const [charityName, setCharityName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const reason = params.get("reason");
        const payFailed = Boolean(params.get("cancelled") || params.get("getpay") === "failed" || params.get("getpay") === "error");
        if (payFailed) {
          setPayNotice(checkoutNotice(reason, Boolean(params.get("cancelled"))));
          window.history.replaceState({}, "", "/checkout");
        }
      }

      if (!accountApi.getToken()) {
        router.push("/login?redirect=/checkout");
        return;
      }

      try {
        await syncLocalCartToServer();
        if (cancelled) return;
        const bundle = await loadCartBundle();
        const itemCount = Number(bundle.summary?.total_items || 0);
        if (itemCount <= 0) {
          setCartEmpty(true);
          await loadAddresses();
          return;
        }
        setCartEmpty(false);

        const result = await validateCart();
        if (!result.valid) {
          const issue = result.issues[0]?.message || "Some items in your cart are no longer available.";
          if (/cart is empty/i.test(issue) && itemCount > 0) {
            setError("We could not save your cart on the server. Check your connection and try Pay Now again.");
          } else if (/cart is empty/i.test(issue)) {
            setCartEmpty(true);
          } else {
            setError(issue);
          }
        } else {
          try {
            await reserveCheckout();
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "";
            if (/cart is empty/i.test(message)) setCartEmpty(true);
            else if (message) setError(message);
          }
        }
        await loadAddresses();
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : apiUnreachableMessage(err));
      } finally {
        if (!cancelled) setReady(true);
      }

      accountApi<{ prefs: { enabled: boolean; charity_id: number | null }; charities: { id: number; name: string }[] }>(
        "/api/v1/account/donations",
      )
        .then((body) => {
          if (cancelled) return;
          setDonate(Boolean(body.prefs?.enabled));
          const chosen = body.charities?.find((row) => row.id === body.prefs?.charity_id) || body.charities?.[0];
          setCharityName(chosen?.name || null);
        })
        .catch(() => undefined);
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || cartEmpty) return;
    calculateTotals();
  }, [selectedAddressId, donate, cartEmpty, ready]);

  async function loadAddresses() {
    try {
      const token = accountApi.getToken();
      if (!token) {
        router.push("/login?redirect=/checkout");
        return;
      }

      const data = await accountApi<{ data?: Address[]; addresses?: Address[] }>("/api/v1/account/addresses");
      const list = data.data || data.addresses || [];
      setAddresses(list);
      const defaultAddr = list.find((a) => a.is_default_shipping) ?? list[0];
      if (defaultAddr) setSelectedAddressId(defaultAddr.public_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : apiUnreachableMessage(err));
    }
  }

  async function calculateTotals(coupon?: string | null, opts?: { forCoupon?: boolean }) {
    try {
      const token = accountApi.getToken();
      if (!token) return false;

      const code = coupon !== undefined ? coupon : couponApplied ? couponCode : null;
      const data = await calculateCheckout({
        shipping_address_id: selectedAddressId,
        coupon_code: code || null,
        donate,
      });
      setTotals(data);
      if (opts?.forCoupon) setCouponError(null);
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not update totals";
      if (/cart is empty/i.test(message)) {
        setCartEmpty(true);
        return false;
      }
      if (opts?.forCoupon) {
        setCouponError(message);
        requestAnimationFrame(() => {
          couponSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      } else {
        setError(message);
      }
      return false;
    }
  }

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setCouponError(null);
    const ok = await calculateTotals(couponCode.trim(), { forCoupon: true });
    setCouponApplied(ok);
  }

  async function removeCoupon() {
    setCouponError(null);
    setCouponApplied(false);
    setCouponCode("");
    await calculateTotals(null);
  }

  async function placeOrder() {
    if (!selectedAddressId) {
      setError("Please select a shipping address");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = accountApi.getToken();
      if (!token) {
        router.push("/login?redirect=/checkout");
        return;
      }

      await syncLocalCartToServer();
      const orderData = await createCheckoutOrder({
        shipping_address_id: selectedAddressId,
        billing_address_id: selectedAddressId,
        buyer_notes: buyerNotes,
        coupon_code: couponApplied ? couponCode : null,
        donate,
      });
      const orderIds = orderData.order_ids?.length ? orderData.order_ids : [orderData.order_id];
      if (orderIds.length !== 1) {
        router.push("/orders");
        return;
      }
      const paymentData = await initiatePayment({
        order_id: orderIds[0],
        gateway: "getpay",
      });
      await handleGetpayInitiate(paymentData);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : apiUnreachableMessage(err);
      setError(/failed to fetch/i.test(message) ? checkoutNotice(message, false) : message);
    } finally {
      setLoading(false);
    }
  }

  function formatPrice(price: string | number) {
    const num = typeof price === "string" ? parseFloat(price) : price;
    return `NPR ${num.toLocaleString()}`;
  }

  return (
    <>
      <PageHero
        eyebrow="Secure checkout"
        title="Review and pay"
        body="Funds stay in escrow until delivery. Pay on https://meroauction.com."
        cta="Back to cart"
        href="/cart"
      />
      <main className="page-shell py-8">
        {payNotice || error || cartEmpty ? (
          <div
            role="alert"
            className={`mb-6 rounded-xl border p-4 text-[14px] ${
              cartEmpty && !payNotice && !error
                ? "border-[#d7e2f2] bg-[#f7faff] text-[#0f1c3f]"
                : "border-[#f5c2c7] bg-[#fff5f5] text-[#e53238]"
            }`}
          >
            {payNotice ||
              error ||
              "Your cart is empty. Add an item, then return here to pay."}
            {cartEmpty ? (
              <button onClick={() => router.push("/cart")} className="nexlo-btn nexlo-btn-blue ml-3 inline-flex h-9 px-3 text-[13px]">
                Back to cart
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <section className="nexlo-card p-5 sm:p-6">
              <h2 className="text-[17px] font-bold text-[#0f1c3f]">Shipping address</h2>
              {addresses.length === 0 ? (
                <div className="mt-4 text-center">
                  <p className="mb-4 text-[13px] text-[#6b7587]">No addresses yet.</p>
                  <button onClick={() => router.push("/account/addresses")} className="nexlo-btn nexlo-btn-blue">
                    Add address
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {addresses.map((addr) => (
                    <label
                      key={addr.public_id}
                      className={`block cursor-pointer rounded-xl border p-4 transition ${
                        selectedAddressId === addr.public_id ? "border-[#3665f3] bg-[#eef3ff]" : "border-[#e7eef6] hover:border-[#ccc]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="address"
                        value={addr.public_id}
                        checked={selectedAddressId === addr.public_id}
                        onChange={() => setSelectedAddressId(addr.public_id)}
                        className="mr-3 accent-[#3665f3]"
                      />
                      <div className="inline-block text-[13px]">
                        <div className="font-semibold text-[#0f1c3f]">{addr.full_name}</div>
                        <div className="text-[#6b7587]">
                          {addr.line1}
                          {addr.line2 ? ` · ${addr.line2}` : ""}
                        </div>
                        <div className="text-[#6b7587]">
                          {addr.city}
                          {addr.region ? `, ${/^\d+$/.test(addr.region) ? `Ward ${addr.region}` : addr.region}` : ""}
                          {addr.postal_code ? ` ${addr.postal_code}` : ""}
                        </div>
                        {addr.phone ? <div className="text-[#6b7587]">{addr.phone}</div> : null}
                        {addr.is_default_shipping ? (
                          <span className="mt-1 inline-block rounded-full bg-[#d1fae5] px-2 py-0.5 text-[11px] font-semibold text-[#0d9488]">
                            Default shipping
                          </span>
                        ) : null}
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </section>

            <section ref={couponSectionRef} className="nexlo-card p-5 sm:p-6">
              <h2 className="text-[17px] font-bold text-[#0f1c3f]">Coupon</h2>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase());
                    if (couponError) setCouponError(null);
                  }}
                  placeholder="Enter coupon code"
                  className={`nexlo-field flex-1 ${couponError ? "border-[#f5c2c7]" : ""}`}
                  disabled={couponApplied}
                  aria-invalid={Boolean(couponError)}
                  aria-describedby={couponError ? "coupon-error" : undefined}
                />
                {couponApplied ? (
                  <button onClick={removeCoupon} className="nexlo-btn nexlo-btn-blue">
                    Remove
                  </button>
                ) : (
                  <button onClick={applyCoupon} disabled={!couponCode.trim()} className="nexlo-btn nexlo-btn-blue disabled:opacity-50">
                    Apply
                  </button>
                )}
              </div>
              {couponError ? (
                <div
                  id="coupon-error"
                  role="alert"
                  className="mt-3 rounded-xl border border-[#f5c2c7] bg-[#fff5f5] px-3 py-2 text-[13px] font-semibold text-[#e53238]"
                >
                  {couponError}
                </div>
              ) : null}
              {couponApplied ? (
                <div role="alert" className="mt-3 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] px-3 py-2 text-[13px] font-semibold text-[#047857]">
                  {couponCode} applied.{" "}
                  {parseFloat(totals.shipping) === 0 && parseFloat(totals.discount) > 0
                    ? "Shipping is free."
                    : `You saved ${formatPrice(totals.discount)}.`}
                </div>
              ) : null}
            </section>

            <section className="nexlo-card p-5 sm:p-6">
              <h2 className="text-[17px] font-bold text-[#0f1c3f]">Round up for charity</h2>
              <label className="mt-3 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 accent-[#3665f3]"
                  checked={donate}
                  onChange={(e) => setDonate(e.target.checked)}
                />
                <span>
                  <span className="block text-[14px] font-semibold text-[#0f1c3f]">
                    Add {parseFloat(totals.donation) > 0 ? formatPrice(totals.donation) : "spare change"} for {charityName || "a Nepal charity"}
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-[#6b7587]">
                    We round the total up to the next NPR 10. Change this any time in Account → Donations.
                  </span>
                </span>
              </label>
            </section>

            <section className="nexlo-card p-5 sm:p-6">
              <h2 className="text-[17px] font-bold text-[#0f1c3f]">Order notes</h2>
              <textarea
                value={buyerNotes}
                onChange={(e) => setBuyerNotes(e.target.value)}
                placeholder="Special instructions for the seller…"
                rows={3}
                className="mt-3 w-full rounded-xl border border-[#e7eef6] px-3 py-2 text-[14px]"
              />
            </section>

            <section className="nexlo-card p-5 sm:p-6">
              <h2 className="text-[17px] font-bold text-[#0f1c3f]">Payment method</h2>
              <div className="mt-3 rounded-xl border border-[#3665f3] bg-[#eef3ff] p-4">
                <div className="text-[14px] font-semibold text-[#0f1c3f]">NMB Bank · GetPay</div>
                <div className="text-[13px] text-[#6b7587]">Visa, Mastercard and connected banks through NCHL GetPay. Funds stay in escrow until delivery.</div>
              </div>
            </section>
          </div>

          <aside className="nexlo-card h-fit p-5 sm:sticky sm:top-4 sm:p-6">
            <h3 className="text-[17px] font-bold text-[#0f1c3f]">Order summary</h3>
            <div className="mt-4 space-y-2 border-b border-[#e7eef6] pb-4 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6b7587]">Subtotal</span>
                <span className="text-[#0f1c3f]">{formatPrice(totals.subtotal)}</span>
              </div>
              {parseFloat(totals.discount) > 0 ? (
                <div className="flex justify-between text-[#0d9488]">
                  <span>Discount</span>
                  <span>-{formatPrice(totals.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-[#6b7587]">Shipping</span>
                <span className="text-[#0f1c3f]">{parseFloat(totals.shipping) === 0 ? "FREE" : formatPrice(totals.shipping)}</span>
              </div>
              {donate && parseFloat(totals.donation) > 0 ? (
                <div className="flex justify-between">
                  <span className="text-[#6b7587]">Charity round-up</span>
                  <span className="text-[#0f1c3f]">{formatPrice(totals.donation)}</span>
                </div>
              ) : null}
            </div>
            <div className="mt-4 flex justify-between text-[18px] font-bold text-[#0f1c3f]">
              <span>Total</span>
              <span className="text-[#3665f3]">{formatPrice(totals.total)}</span>
            </div>
            <button
              onClick={placeOrder}
              disabled={loading || !selectedAddressId || cartEmpty}
              className="nexlo-btn nexlo-btn-blue mt-6 h-11 w-full disabled:opacity-50"
            >
              {loading ? "Processing…" : "Pay Now"}
            </button>
            <p className="mt-4 text-center text-[12px] text-[#6b7587]">
              By placing your order you agree to our Terms and Privacy Policy. Escrow holds funds until delivery.
            </p>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <div id="checkout" hidden />
    </>
  );
}
