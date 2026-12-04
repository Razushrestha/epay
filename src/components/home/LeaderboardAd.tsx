"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { BannerMedia, isBannerVideo } from "@/components/home/BannerMedia";

const DEFAULT_VIDEO = "/leaderboard-ad.mp4";
const DEFAULT_POSTER = "/ads/leaderboard-1696x120.jpg";

type Banner = { title: string; image_url: string | null; link: string | null; position: string };

export function LeaderboardAd({ position = "home_leaderboard" }: { position?: string }) {
  const [banner, setBanner] = useState<Banner | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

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
  const uploaded = String(banner?.image_url || "").trim();
  const useUpload = Boolean(uploaded);
  const videoSrc = useUpload && isBannerVideo(uploaded) ? uploaded : DEFAULT_VIDEO;

  useEffect(() => {
    const node = videoRef.current;
    if (!node) return;
    node.muted = true;
    node.playsInline = true;
    const play = () => {
      node.muted = true;
      void node.play().catch(() => undefined);
    };
    play();
    node.addEventListener("loadeddata", play);
    node.addEventListener("canplay", play);
    return () => {
      node.removeEventListener("loadeddata", play);
      node.removeEventListener("canplay", play);
    };
  }, [videoSrc, useUpload]);

  return (
    <section className="page-shell pt-6" aria-label="Advertisement">
      <Link
        href={href}
        className="relative block h-[120px] max-h-[120px] w-full overflow-hidden rounded-[16px] border border-[#e7eef6] bg-[#111827] shadow-[0_10px_28px_-18px_rgba(15,28,63,0.4)]"
        aria-label={banner?.title || "Advertisement"}
      >
        {useUpload && !isBannerVideo(uploaded) ? (
          <BannerMedia src={uploaded} alt={banner?.title || "Advertisement"} className="h-[120px] w-full object-cover" />
        ) : (
          <video
            ref={videoRef}
            key={videoSrc}
            className="h-[120px] w-full object-cover"
            width={1696}
            height={120}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster={DEFAULT_POSTER}
          >
            <source src={videoSrc} type="video/mp4" />
            <source src="/ads/leaderboard-1696x120.mp4" type="video/mp4" />
          </video>
        )}
      </Link>
    </section>
  );
}
