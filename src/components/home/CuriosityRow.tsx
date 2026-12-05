"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { categorySearchHref, fetchCategoryTree, type CatalogNode } from "@/lib/catalog";
import { categoryTileImages, curiosityTiles } from "@/lib/home-data";

function tileImage(node: CatalogNode, index: number) {
  return categoryTileImages[node.slug] || curiosityTiles[index % curiosityTiles.length]?.img || "/categories/art.png";
}

/** Live catalog tiles. Each one opens seller listings for that category. */
export function CuriosityRow() {
  const [categories, setCategories] = useState<CatalogNode[]>([]);

  useEffect(() => {
    fetchCategoryTree()
      .then((tree) => setCategories(tree.slice(0, 7)))
      .catch(() => setCategories([]));
  }, []);

  const tiles = categories.length
    ? categories.map((cat, index) => ({
        name: cat.name,
        href: categorySearchHref(cat.id),
        img: tileImage(cat, index),
      }))
    : curiosityTiles;

  return (
    <section className="pt-6 sm:pt-7" aria-labelledby="curiosity-heading">
      <div className="page-shell">
        <h2 id="curiosity-heading" className="text-[22px] font-extrabold tracking-tight text-[#0f1c3f] sm:text-[26px]">
          Shop by category
        </h2>
      </div>
      <div className="page-shell mt-3 sm:mt-4">
        <div className="flex gap-2 sm:gap-3">
          {tiles.map((item, index) => (
            <Link
              key={`${item.name}-${index}`}
              href={item.href}
              className="min-w-0 flex-1 text-center text-[#0f1c3f] hover:text-[#3665f3]"
            >
              <span className="relative block aspect-[4/5] overflow-hidden rounded-[18px]">
                <Image src={item.img} alt="" fill sizes="160px" className="object-cover" />
              </span>
              <span className="mt-2 block text-[13px] font-bold leading-snug sm:text-[14px]">{item.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
