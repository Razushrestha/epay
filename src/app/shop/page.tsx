import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Shop now | MeroAuction",
  description: "Shop coins, stamps, antiques, cards, luxury, and more. Delivery across Nepal is NPR 200.",
};

const bannerTiles = [
  { src: "/shop/tile-light.jpg", alt: "Car light" },
  { src: "/shop/tile-sneakers.jpg", alt: "Sneakers" },
  { src: "/shop/tile-bag.jpg", alt: "Handbag" },
  { src: "/shop/tile-laptop.jpg", alt: "Laptop" },
  { src: "/shop/tile-hammock.jpg", alt: "Hammock" },
  { src: "/shop/tile-phone.jpg", alt: "Phone" },
  { src: "/shop/tile-turtle.jpg", alt: "Plush toy" },
  { src: "/shop/tile-person.jpg", alt: "Camera" },
];

const sections = [
  {
    title: "Shop top categories",
    href: "/deals",
    items: [
      { label: "Banknotes & Coins", img: "/categories/art.png", href: "/categories/banknotes-coins" },
      { label: "Stamps", img: "/trending/collectibles.png", href: "/categories/stamps" },
      { label: "Medals & Tokens", img: "/shop/shop-baseball.png", href: "/categories/medals-tokens" },
      { label: "Antiques & Collectibles", img: "/shop/shop-art.png", href: "/categories/antiques-collectibles" },
      { label: "Trading Cards", img: "/shop/shop-card.png", href: "/categories/trading-cards" },
      { label: "Luxury Items", img: "/shop/shop-luxury-watch.png", href: "/categories/luxury-items" },
    ],
  },
  {
    title: "Collectibles",
    href: "/categories/antiques-collectibles",
    items: [
      { label: "Coins", img: "/categories/art.png", href: "/categories/banknotes-coins" },
      { label: "Banknotes", img: "/trending/collectibles.png", href: "/categories/banknotes-coins" },
      { label: "Stamps", img: "/shop/shop-comic.png", href: "/categories/stamps" },
      { label: "Medals", img: "/shop/shop-baseball.png", href: "/categories/medals-tokens" },
      { label: "Trading cards", img: "/shop/shop-card.png", href: "/categories/trading-cards" },
      { label: "Autographs", img: "/premium/watch.jpg", href: "/categories/autographed-items" },
    ],
  },
  {
    title: "Luxury & limited",
    href: "/categories/luxury-items",
    items: [
      { label: "Watches", img: "/shop/shop-luxury-watch.png", href: "/categories/luxury-items" },
      { label: "Bags", img: "/shop/shop-handbag.png", href: "/categories/luxury-items" },
      { label: "Shoes", img: "/promo/sneaker.png", href: "/categories/luxury-items" },
      { label: "Limited edition", img: "/shop/shop-figure.png", href: "/categories/limited-edition-items" },
      { label: "Image rights", img: "/shop/shop-camera.png", href: "/categories/image-video-rights" },
      { label: "Other items", img: "/trending/motors.png", href: "/categories/others" },
    ],
  },
];

export default function ShopPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="page-shell pt-4">
        <div className="hero-bg relative flex flex-col justify-center gap-6 overflow-hidden rounded-[20px] px-6 py-8 sm:px-8 lg:h-[300px] lg:flex-row lg:items-center lg:justify-between lg:px-12">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/40" />
          <div className="relative max-w-[420px] shrink-0">
            <p className="nexlo-kicker">Shop</p>
            <h1 className="mt-2 text-[34px] font-extrabold leading-[1.05] tracking-tight text-[#0f1c3f] sm:text-[40px]">
              Direct to you
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-[#4b5563]">Delivery across Nepal is NPR 200, with escrow on every order.</p>
          </div>
          <div className="grid w-full max-w-[560px] grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5 lg:w-[560px]">
            {bannerTiles.map((tile) => (
              <span key={tile.src} className="relative aspect-square overflow-hidden rounded-[12px] bg-white">
                <Image src={tile.src} alt={tile.alt} fill sizes="140px" className="object-cover" priority />
              </span>
            ))}
          </div>
        </div>
      </section>

      {sections.map((section, index) => (
        <section
          key={section.title}
          id={index === 0 ? "top-categories" : undefined}
          className="page-shell pt-8"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[22px] font-extrabold tracking-tight text-[#0f1c3f] sm:text-[26px]">{section.title}</h2>
            <Link href={section.href} className="shrink-0 text-[14px] font-medium text-[#3665f3] hover:underline">
              Shop all ›
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {section.items.map((item) => (
              <Link key={item.label} href={item.href} className="group text-center">
                <span className="relative block aspect-[5/4] overflow-hidden rounded-[18px] bg-[#ececef]">
                  <Image
                    src={item.img}
                    alt={item.label}
                    fill
                    sizes="180px"
                    className="object-contain p-3.5 transition duration-300 group-hover:scale-[1.03]"
                  />
                </span>
                <span className="mt-2.5 block text-[13px] leading-snug text-[#3a3a3a]">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <div className="pt-10">
        <SiteFooter />
      </div>
    </main>
  );
}
