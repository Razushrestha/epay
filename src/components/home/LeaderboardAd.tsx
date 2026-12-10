"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { BannerMedia, isBannerVideo } from "@/components/home/BannerMedia";

const EVEREST_BANNER = {
  src: "/everest_colour_banner_1760x180.webp",
  alt: "Everest Colour. Colours that last, beauty that inspires.",
};

const FALLBACKS: Record<string, { src: string; alt: string }> = {
  home_leaderboard: EVEREST_BANNER,
  home_listings: EVEREST_BANNER,
  home_trust: EVEREST_BANNER,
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
  const pinnedCreative = Boolean(FALLBACKS[position]);
  const useUpload = !pinnedCreative && Boolean(uploaded) && !isBannerVideo(uploaded);
  const alt = banner?.title || fallback.alt;

  return (
    <section className="page-shell pt-6" aria-label="Advertisement">
      <Link
        href={href}
        className="leaderboard-ad relative block h-[108px] w-full overflow-hidden rounded-[16px] border border-[#e7eef6] bg-[#0b6bb3] shadow-[0_10px_28px_-18px_rgba(15,28,63,0.4)] sm:h-[148px] lg:h-[180px]"
        aria-label={alt}
      >
        {useUpload ? (
          <BannerMedia src={uploaded} alt={alt} className="absolute inset-0 h-full w-full max-w-none object-cover object-center" />
        ) : (
          <Image
            src={fallback.src}
            alt={alt}
            fill
            sizes="100vw"
            className="max-w-none object-cover object-center"
            priority={position === "home_leaderboard"}
          />
        )}
      </Link>
    </section>
  );
}
