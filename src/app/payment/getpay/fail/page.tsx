"use client";

import { useEffect } from "react";
import Link from "next/link";
import { apiBase } from "@/lib/account-api";
import { tokenFromLocation } from "@/lib/getpay-client";

export default function GetpayFailPage() {
  useEffect(() => {
    if (window.top && window.top !== window.self) {
      window.top.location = window.self.location.href;
      return;
    }
    const token = tokenFromLocation();
    if (!token) return;
    void fetch(`${apiBase}/api/v1/payments/getpay/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
  }, []);

  return (
    <main className="mx-auto max-w-lg p-8 text-center">
      <h1 className="text-[22px] font-bold text-[#0f1c3f]">Payment did not go through</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-[#6b7587]">
        NMB GetPay cancelled or declined this attempt. Your order is still unpaid. You can try Pay Now again.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/checkout?getpay=failed" className="nexlo-btn nexlo-btn-blue">
          Try again
        </Link>
        <Link href="/orders" className="nexlo-btn nexlo-btn-ghost">
          Orders
        </Link>
      </div>
    </main>
  );
}
