"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiBase } from "@/lib/account-api";
import { breakOutOfIframe, tokenFromLocation } from "@/lib/getpay-client";
import { CongratsCelebration } from "@/components/commerce/CongratsCelebration";

export default function GetpaySuccessPage() {
  const [state, setState] = useState<"checking" | "ok" | "wait" | "fail">("checking");
  const [detail, setDetail] = useState("Confirming your payment with the bank…");

  useEffect(() => {
    if (breakOutOfIframe()) return;
    const token = tokenFromLocation();
    if (!token) {
      setState("wait");
      setDetail("Waiting for a confirmation token from GetPay. If you already paid, check Orders in a minute.");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/api/v1/payments/getpay/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (body.verified) {
          setState("ok");
          setDetail(`Payment confirmed${body.order_number ? ` for ${body.order_number}` : ""}. Funds stay in escrow until delivery.`);
        } else {
          setState("wait");
          setDetail(
            "GetPay returned you here, but the bank has not confirmed the payment yet. Do not pay again. Check Orders shortly, or contact support with your order number.",
          );
        }
      } catch {
        if (!cancelled) {
          setState("fail");
          setDetail("Could not reach the server to confirm GetPay. Check Orders before paying again.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto max-w-lg p-8 text-center">
      {state === "ok" ? <CongratsCelebration variant="purchase" /> : null}
      <h1 className="text-[22px] font-bold text-[#0f1c3f]">
        {state === "ok" ? "Congratulations" : state === "fail" ? "Could not confirm" : "Checking payment"}
      </h1>
      <p className="mt-3 text-[14px] leading-relaxed text-[#6b7587]">{detail}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/orders?success=1" className="nexlo-btn nexlo-btn-blue">
          Go to orders
        </Link>
        <Link href="/checkout" className="nexlo-btn nexlo-btn-ghost">
          Back to checkout
        </Link>
      </div>
    </main>
  );
}
