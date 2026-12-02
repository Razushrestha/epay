"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";

type Banner = { title: string; image_url: string | null; link: string | null; position: string };

export function LeaderboardAd({ position = "home_leaderboard" }: { position?: string }) {
  const [banner, setBanner] = useState<Banner | null>(null);

  useEffect(() => {
    accountApi<{ data: Banner[] }>("/api/v1/site/banners")
      .then((body) => {
        const rows = body.data || [];
        const match =
          rows.find((row) => row.position === position) ||
          (position === "home_leaderboard" ? rows.find((row) => row.position === "home_deals") : undefined);
        setBanner(match || null);
      })
      .catch(() => undefined);
  }, [position]);

  const href = banner?.link || "/sell";
  const inner = banner?.image_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={banner.image_url} alt={banner.title || "Advertisement"} className="h-full w-full object-cover" />
  ) : (
    <span className="flex h-full w-full items-center justify-between gap-6 bg-[linear-gradient(105deg,#dbe7ff_0%,#eef4ff_38%,#e7fbf4_100%)] px-6 sm:px-10">
      <span className="min-w-0">
        <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b7587]">Advertisement</span>
        <span className="mt-0.5 block truncate text-[16px] font-extrabold tracking-tight text-[#0f1c3f] sm:text-[20px]">
          {banner?.title || "Advertise on MeroAuction"}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-[#3665f3] px-6 py-2 text-[13px] font-semibold text-white">
        Book this ad
      </span>
    </span>
  );

  return (
    <section className="page-shell pt-6" aria-label="Advertisement">
      <div className="h-[120px] w-full overflow-hidden rounded-[16px] border border-[#e7eef6] bg-white shadow-[0_10px_28px_-18px_rgba(15,28,63,0.4)]">
        <Link href={href} className="block h-full w-full" aria-label={banner?.title || "Advertisement"}>
          {inner}
        </Link>
      </div>
    </section>
  );
}
