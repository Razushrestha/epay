"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiBase } from "@/lib/account-api";
import { tokenFromLocation, verifyGetpayReturnToken } from "@/lib/getpay-client";
import { CongratsCelebration } from "@/components/commerce/CongratsCelebration";

export default function GetpayFailPage() {
  const [state, setState] = useState<"checking" | "ok" | "fail">("checking");
  const [detail, setDetail] = useState("Checking this attempt with the bank…");

  useEffect(() => {
    if (window.top && window.top !== window.self) {
      window.top.location = window.self.location.href;
      return;
    }
    let cancelled = false;

    (async () => {
      const token = tokenFromLocation();
      if (!token) {
        setState("fail");
        setDetail("NMB GetPay cancelled or declined this attempt. Your order is still unpaid. You can try Pay Now again.");
        return;
      }
      try {
        const body = await verifyGetpayReturnToken(apiBase, token);
        if (cancelled) return;
        if (body.verified) {
          setState("ok");
          setDetail(`Payment confirmed${body.order_number ? ` for ${body.order_number}` : ""}. Funds stay in escrow until delivery.`);
          return;
        }
        setState("fail");
        setDetail("NMB GetPay cancelled or declined this attempt. Your order is still unpaid. You can try Pay Now again.");
      } catch {
        if (!cancelled) {
          setState("fail");
          setDetail("Could not confirm this attempt with the bank. Check Orders before paying again.");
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
        {state === "checking" ? "Checking payment" : state === "ok" ? "Congratulations" : "Payment did not go through"}
      </h1>
      <p className="mt-3 text-[14px] leading-relaxed text-[#6b7587]">{detail}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {state === "ok" ? (
          <Link href="/orders?success=1" className="nexlo-btn nexlo-btn-blue">
            Go to orders
          </Link>
        ) : (
          <Link href="/checkout?getpay=failed" className="nexlo-btn nexlo-btn-blue">
            Try again
          </Link>
        )}
        <Link href="/orders" className="nexlo-btn nexlo-btn-ghost">
          Orders
        </Link>
      </div>
    </main>
  );
}
