"use client";

import { useEffect, useState } from "react";

const GAVEL_GIF = "/congrats-gavel.gif";

type Variant = "won" | "purchase";

const COPY: Record<Variant, { title: string; body: string }> = {
  won: {
    title: "Congratulations, you won the bid",
    body: "Pay within 48 hours to complete your order. Funds stay in escrow until delivery.",
  },
  purchase: {
    title: "Congratulations",
    body: "Your purchase is confirmed. Funds stay in escrow until delivery.",
  },
};

export function CongratsCelebration({
  variant,
  open: openProp = true,
  onClose,
}: {
  variant: Variant;
  open?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(openProp);
  const copy = COPY[variant];

  useEffect(() => {
    setOpen(openProp);
  }, [openProp]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function dismiss() {
    setOpen(false);
    onClose?.();
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#070b14]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="congrats-title"
      onClick={dismiss}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-[28px] bg-black text-center shadow-[0_24px_80px_-20px_rgba(0,0,0,0.7)]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={GAVEL_GIF} alt="" className="mx-auto h-[220px] w-auto object-contain sm:h-[260px]" />
        <div className="px-6 pb-7 pt-1">
          <h2 id="congrats-title" className="text-[20px] font-extrabold leading-snug text-white">
            {copy.title}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-[#c5ccd8]">{copy.body}</p>
          <button type="button" className="nexlo-btn nexlo-btn-blue mt-5 w-full" onClick={dismiss}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
