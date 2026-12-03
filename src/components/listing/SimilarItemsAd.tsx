"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { BannerMedia } from "@/components/home/BannerMedia";

type Banner = { title: string; image_url: string | null; link: string | null; position: string };

export function SimilarItemsAd({ className = "" }: { className?: string }) {
  const [banner, setBanner] = useState<Banner | null>(null);

  useEffect(() => {
    accountApi<{ data: Banner[] }>("/api/v1/site/banners")
      .then((body) => {
        const rows = body.data || [];
        setBanner(rows.find((row) => row.position === "listing_similar") || null);
      })
      .catch(() => undefined);
  }, []);

  const href = banner?.link || "/sell";

  return (
    <Link
      href={href}
      aria-label={banner?.title || "Advertisement"}
      className={`flex h-full min-h-[160px] overflow-hidden rounded-xl border border-[#e7eef6] bg-white hover:shadow-sm ${className}`}
    >
      {banner?.image_url ? (
        <BannerMedia src={banner.image_url} alt={banner.title || "Advertisement"} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full flex-col justify-between bg-[linear-gradient(160deg,#dbe7ff_0%,#eef4ff_42%,#e7fbf4_100%)] p-4">
          <span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b7587]">Advertisement</span>
            <span className="mt-1.5 block text-[16px] font-extrabold leading-snug tracking-tight text-[#0f1c3f] sm:text-[18px]">
              {banner?.title || "Advertise on MeroAuction"}
            </span>
            <span className="mt-1.5 block text-[12px] leading-snug text-[#5b6578]">
              Reach buyers next to similar listings.
            </span>
          </span>
          <span className="mt-4 inline-flex w-fit rounded-full bg-[#3665f3] px-4 py-1.5 text-[12px] font-semibold text-white">
            Book this space
          </span>
        </span>
      )}
    </Link>
  );
}
