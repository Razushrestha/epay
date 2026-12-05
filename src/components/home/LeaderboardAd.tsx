"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { BannerMedia, isBannerVideo } from "@/components/home/BannerMedia";

const FALLBACKS: Record<string, { src: string; alt: string }> = {
  home_leaderboard: {
    src: "/everest_royal_redesigned_1760x180.webp",
    alt: "Everest Colour. Royal finish for a royal home.",
  },
  home_listings: {
    src: "/everest_royal_banner_final_1760x180.webp",
    alt: "Everest Colour. Royal finish for a royal home.",
  },
  home_trust: {
    src: "/ads/everest-tomorrow.jpg",
    alt: "Everest Colour. Choose Everest Colour for a brighter tomorrow.",
  },
};

type Banner = { title: string; image_url: string | null; link: string | null; position: string };

export function LeaderboardAd({ position = "home_leaderboard" }: { position?: string }) {
  const [banner, setBanner] = useState<Banner | null>(null);

  useEffect(() => {
    accountApi<{ data: Banner[] }>("/api/v1/site/banners")
      .then((body) => {
        const rows = body.data || [];
        const match = rows.find((row) => row.position === position);
        setBanner(match || null);
      })
      .catch(() => undefined);
  }, [position]);

  const fallback = FALLBACKS[position] || FALLBACKS.home_leaderboard;
  const href = banner?.link || "/shop";
  const uploaded = String(banner?.image_url || "").trim();
  const pinnedCreative = position === "home_leaderboard" || position === "home_listings";
  const useUpload = !pinnedCreative && Boolean(uploaded) && !isBannerVideo(uploaded);
  const alt = banner?.title || fallback.alt;

  return (
    <section className="page-shell pt-6" aria-label="Advertisement">
      <Link
        href={href}
        className="relative block h-[140px] w-full overflow-hidden rounded-[16px] border border-[#e7eef6] bg-[#d7eefc] shadow-[0_10px_28px_-18px_rgba(15,28,63,0.4)] sm:h-[160px] lg:h-[180px]"
        aria-label={alt}
      >
        {useUpload ? (
          <BannerMedia src={uploaded} alt={alt} className="h-full w-full object-cover" />
        ) : (
          <Image
            src={fallback.src}
            alt={alt}
            fill
            sizes="(min-width: 1280px) 1760px, 100vw"
            className={pinnedCreative ? "object-contain" : "object-cover"}
            priority={position === "home_leaderboard"}
          />
        )}
      </Link>
    </section>
  );
}
