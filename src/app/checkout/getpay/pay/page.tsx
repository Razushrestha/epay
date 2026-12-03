"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadGetpayBundle, prepareGetpayPayPage, readGetpaySdk } from "@/lib/getpay-client";

export default function GetpayPayPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sdk = readGetpaySdk();
    if (!sdk?.scriptUrl) {
      setError("GetPay session expired. Go back to checkout and tap Pay Now again.");
      return;
    }
    prepareGetpayPayPage();
    let cancelled = false;
    loadGetpayBundle(sdk.scriptUrl).catch((err: Error) => {
      if (!cancelled) setError(err.message);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-[22px] font-bold text-[#0f1c3f]">Could not open card checkout</h1>
        <p className="mt-3 text-[14px] text-[#6b7587]">{error}</p>
        <Link href="/checkout" className="nexlo-btn nexlo-btn-blue mt-6 inline-flex">
          Back to checkout
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white">
      <style>{`
        #number-container, #securityCode-container {
          position: relative;
          min-height: 44px;
          background: #fff;
        }
        #number-container iframe, #securityCode-container iframe {
          width: 100% !important;
          min-height: 44px !important;
        }
      `}</style>
      <div id="checkout" />
    </main>
  );
}
