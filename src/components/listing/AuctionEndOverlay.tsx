"use client";

import { useEffect, useState } from "react";

const COUNTDOWN_GIF = "/5ee41d1a-0763-4be7-9a3d-dc3906e05d52.gif";
const FLOWERS = ["🌸", "🌺", "🌼", "💮", "🌷", "🏵️"] as const;

type Phase = "countdown" | "winner" | "outbid";

export function AuctionEndOverlay({
  phase,
  onDone,
}: {
  phase: Phase | null;
  onDone: () => void;
}) {
  const [petals] = useState(() =>
    Array.from({ length: 22 }, (_, i) => ({
      id: i,
      emoji: FLOWERS[i % FLOWERS.length],
      left: `${(i * 17) % 100}%`,
      delay: `${(i % 8) * 0.18}s`,
      duration: `${2.4 + (i % 5) * 0.35}s`,
      size: 22 + (i % 5) * 8,
    })),
  );

  useEffect(() => {
    if (!phase) return;
    const ms = phase === "countdown" ? 3400 : 7000;
    const t = window.setTimeout(onDone, ms);
    return () => window.clearTimeout(t);
  }, [phase, onDone]);

  if (!phase) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#070b14]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auction-end-title"
      onClick={onDone}
    >
      {phase === "winner"
        ? petals.map((petal) => (
            <span
              key={petal.id}
              aria-hidden
              className="pointer-events-none absolute top-[-8%]"
              style={{
                left: petal.left,
                fontSize: petal.size,
                animation: `auction-petal ${petal.duration} ${petal.delay} linear forwards`,
              }}
            >
              {petal.emoji}
            </span>
          ))
        : null}

      <div
        className="relative w-full max-w-sm overflow-hidden rounded-[28px] bg-black text-center shadow-[0_24px_80px_-20px_rgba(0,0,0,0.7)]"
        onClick={(event) => event.stopPropagation()}
      >
        {phase === "countdown" ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={COUNTDOWN_GIF} alt="" className="mx-auto h-[240px] w-auto object-contain sm:h-[280px]" />
            <div className="px-6 pb-7 pt-1">
              <h2 id="auction-end-title" className="text-[22px] font-extrabold text-white">
                Countdown over
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[#c5ccd8]">This auction has ended.</p>
            </div>
          </>
        ) : null}

        {phase === "winner" ? (
          <div className="px-6 py-8">
            <p className="text-[42px]" aria-hidden>
              🎉
            </p>
            <h2 id="auction-end-title" className="mt-2 text-[22px] font-extrabold leading-snug text-white">
              Congratulations, you won the bid
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#c5ccd8]">
              Pay within 48 hours to complete your order. Funds stay in escrow until delivery.
            </p>
            <button type="button" className="nexlo-btn nexlo-btn-blue mt-5 w-full" onClick={onDone}>
              Continue
            </button>
          </div>
        ) : null}

        {phase === "outbid" ? (
          <div className="px-6 py-8">
            <p className="text-[96px] leading-none" aria-hidden>
              😢
            </p>
            <h2 id="auction-end-title" className="mt-3 text-[22px] font-extrabold text-white">
              You were outbid
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#c5ccd8]">
              This auction has ended and another bidder won.
            </p>
            <button type="button" className="nexlo-btn nexlo-btn-blue mt-5 w-full" onClick={onDone}>
              Continue
            </button>
          </div>
        ) : null}
      </div>

      <style>{`
        @keyframes auction-petal {
          0% { transform: translateY(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(120vh) rotate(280deg); opacity: 0.2; }
        }
      `}</style>
    </div>
  );
}
