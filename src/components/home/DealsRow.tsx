"use client";

import Image from "next/image";
import Link from "next/link";
import { LiveDeals } from "@/components/home/LiveDeals";
import { todaysDeals } from "@/lib/home-data";

function CuratedDeals() {
  return (
    <div className="no-scrollbar mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {todaysDeals.map((deal) => (
        <Link key={deal.id} href="/deals" className="group overflow-hidden rounded-xl border border-[#e7eef6] bg-white">
          <span className="relative block aspect-[17/13] bg-[#f4f8fd]">
            <Image src={deal.img} alt="" fill sizes="200px" className="object-cover" />
            {deal.off ? (
              <span className="absolute left-2 top-2 rounded bg-[#e53238] px-1.5 py-[2px] text-[10px] font-bold text-white">
                {deal.off}
              </span>
            ) : null}
          </span>
          <span className="block p-2.5">
            <span className="line-clamp-2 min-h-[32px] text-[12.5px] font-medium text-[#0f1c3f]">{deal.title}</span>
            <span className="mt-1.5 block text-[15px] font-bold">{deal.price}</span>
            {deal.was ? <span className="text-[11px] text-[#6b7587] line-through">{deal.was}</span> : null}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function DealsRow() {
  return (
    <section className="page-shell pt-7">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-[20px] font-extrabold text-[#0f1c3f]">Today&apos;s Deals</h2>
          <p className="mt-[2px] text-[12px] text-[#6b7587]">Live listings with a compare-at price, featured, or promoted.</p>
        </div>
        <Link href="/deals" className="shrink-0 text-[12.5px] text-[#3665f3] hover:underline">
          View all deals →
        </Link>
      </div>
      <LiveDeals compact limit={6} empty={<CuratedDeals />} />
    </section>
  );
}
