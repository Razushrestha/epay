"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const slides = [
  {
    eyebrow: "Welcome to MeroAuction",
    title: "All your favorites in one place",
    body: "Discover deals, unique finds, and top brands from Nepal and beyond.",
    cta: "Shop now",
    href: "/shop",
    photo: "/categories/elec-hero-banner.jpg",
    position: "object-[center_55%]",
  },
  {
    eyebrow: "Buyer protection",
    title: "Get your order or your money back",
    body: "Shop with escrow on every order, plus easy returns across Nepal.",
    cta: "Learn more",
    href: "/buyer-protection",
    photo: "/categories/fashion-person.jpg",
    position: "object-[center_35%]",
  },
  {
    eyebrow: "Auctions ending soon",
    title: "Bid live. Win it before it's gone",
    body: "Proxy bidding, live prices, and fair soft-close rules.",
    cta: "View auctions",
    href: "/deals",
    photo: "/categories/collect-person.jpg",
    position: "object-center",
  },
];

export function HeroSection() {
  const [index, setIndex] = useState(0);
  const slide = slides[index];

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="page-shell pt-3 md:pt-4">
      <div className="relative h-[240px] overflow-hidden rounded-[18px] sm:h-[280px] lg:h-[320px]">
        {slides.map((item, i) => (
          <Image
            key={item.photo}
            src={item.photo}
            alt=""
            fill
            priority={i === 0}
            sizes="(min-width: 1280px) 1180px, 100vw"
            className={`object-cover transition-opacity duration-500 ${item.position} ${i === index ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/18 to-transparent" />

        <div className="relative z-10 flex h-full max-w-[560px] flex-col justify-center px-6 py-8 sm:px-10 lg:px-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/80">{slide.eyebrow}</p>
          <h1 className="mt-1.5 text-[26px] font-extrabold leading-[1.12] tracking-tight text-white sm:text-[34px] lg:text-[40px]">
            {slide.title}
          </h1>
          <p className="mt-2 max-w-[420px] text-[14px] leading-relaxed text-white/90 sm:text-[15px]">{slide.body}</p>
          <Link
            href={slide.href}
            className="mt-5 inline-flex w-fit items-center rounded-full bg-white px-5 py-2.5 text-[14px] font-semibold text-[#0f1c3f] shadow-sm hover:bg-white/92"
          >
            {slide.cta}
          </Link>
        </div>

        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-[7px] rounded-full transition-all ${i === index ? "w-5 bg-white" : "w-[7px] bg-white/50"}`}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
