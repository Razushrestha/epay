"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { categorySearchHref, fetchCategoryTree, type CatalogNode } from "@/lib/catalog";
import { categoryTileImages, curiosityTiles } from "@/lib/home-data";

function tileImage(node: CatalogNode, index: number) {
  return categoryTileImages[node.slug] || curiosityTiles[index % curiosityTiles.length]?.img || "/categories/art.png";
}

/** Live catalog tiles. Each one opens seller listings for that category. */
export function CuriosityRow() {
  const [categories, setCategories] = useState<CatalogNode[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const paused = useRef(false);

  useEffect(() => {
    fetchCategoryTree()
      .then((tree) => setCategories(tree))
      .catch(() => setCategories([]));
  }, []);

  const tiles = categories.length
    ? categories.map((cat, index) => ({
        name: cat.name,
        href: categorySearchHref(cat.id),
        img: tileImage(cat, index),
      }))
    : curiosityTiles;

  const loop = tiles.length > 1 ? [...tiles, ...tiles] : tiles;

  useEffect(() => {
    const el = scroller.current;
    if (!el || tiles.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const tick = () => {
      if (paused.current) return;
      const card = el.querySelector("[data-cat-tile]") as HTMLElement | null;
      if (!card) return;
      const styles = getComputedStyle(el);
      const gap = Number.parseFloat(styles.columnGap || styles.gap) || 12;
      const step = card.getBoundingClientRect().width + gap;
      const loopWidth = el.scrollWidth / 2;
      const next = el.scrollLeft + step;
      if (next >= loopWidth - 1) {
        el.scrollLeft = next - loopWidth;
      } else {
        el.scrollTo({ left: next, behavior: "smooth" });
      }
    };

    const id = window.setInterval(tick, 2000);
    return () => window.clearInterval(id);
  }, [tiles.length]);

  return (
    <section className="pt-6 sm:pt-7" aria-labelledby="curiosity-heading">
      <div className="page-shell">
        <h2 id="curiosity-heading" className="text-[22px] font-extrabold tracking-tight text-[#0f1c3f] sm:text-[26px]">
          Shop by category
        </h2>
      </div>
      <div
        ref={scroller}
        className="no-scrollbar mt-3 flex gap-3 overflow-x-auto overscroll-x-contain scroll-smooth px-[max(16px,env(safe-area-inset-left))] pb-2 sm:mt-4 sm:gap-4 sm:px-6 xl:px-8"
        onMouseEnter={() => {
          paused.current = true;
        }}
        onMouseLeave={() => {
          paused.current = false;
        }}
        onTouchStart={() => {
          paused.current = true;
        }}
        onTouchEnd={() => {
          paused.current = false;
        }}
      >
        {loop.map((item, index) => (
          <Link
            key={`${item.name}-${index}`}
            href={item.href}
            data-cat-tile=""
            className="flex w-[108px] min-w-[108px] max-w-[108px] flex-none flex-col items-center text-[#0f1c3f] hover:text-[#3665f3] sm:w-[148px] sm:min-w-[148px] sm:max-w-[148px]"
          >
            <span className="relative block h-[108px] w-[108px] overflow-hidden rounded-2xl sm:h-[148px] sm:w-[148px]">
              <Image src={item.img} alt="" fill sizes="148px" className="object-cover" />
            </span>
            <span className="mt-2 line-clamp-2 w-full min-h-[2.4em] text-center text-[12px] font-bold leading-tight sm:text-[13.5px]">
              {item.name}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
