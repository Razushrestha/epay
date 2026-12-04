"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiBase, getToken } from "@/lib/account-api";
import { readGetpayPaymentId, tokenFromLocation } from "@/lib/getpay-client";
import { CongratsCelebration } from "@/components/commerce/CongratsCelebration";

export default function GetpaySuccessPage() {
  const [state, setState] = useState<"checking" | "ok" | "wait" | "fail">("checking");
  const [detail, setDetail] = useState("Confirming your payment with the bank…");

  useEffect(() => {
    if (window.top && window.top !== window.self) {
      window.top.location = window.self.location.href;
      return;
    }
    let cancelled = false;

    async function confirmToken(token: string) {
      const res = await fetch(`${apiBase}/api/v1/payments/getpay/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, tokenInfo: token }),
      });
      return (await res.json().catch(() => ({}))) as { verified?: boolean; order_number?: string };
    }

    async function pollSavedPayment() {
      const paymentId = readGetpayPaymentId();
      const token = getToken();
      if (!paymentId || !token) return false;
      const res = await fetch(`${apiBase}/api/v1/payments/status/${paymentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json().catch(() => ({}))) as { payment?: { status?: string; order_number?: string } };
      return body.payment?.status === "completed" ? body.payment : null;
    }

    (async () => {
      try {
        const token = tokenFromLocation();
        if (token) {
          const body = await confirmToken(token);
          if (cancelled) return;
          if (body.verified) {
            setState("ok");
            setDetail(`Payment confirmed${body.order_number ? ` for ${body.order_number}` : ""}. Funds stay in escrow until delivery.`);
            return;
          }
        }
        for (let i = 0; i < 12; i++) {
          const paid = await pollSavedPayment();
          if (cancelled) return;
          if (paid) {
            setState("ok");
            setDetail(`Payment confirmed${paid.order_number ? ` for ${paid.order_number}` : ""}. Funds stay in escrow until delivery.`);
            return;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
        if (cancelled) return;
        setState("wait");
        setDetail(
          "GetPay sent you back, but the confirmation token was missing. Do not pay again. Open Orders in a minute. If it is still unpaid, tap Pay now once more from that order.",
        );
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
