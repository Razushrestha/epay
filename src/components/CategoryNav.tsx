"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CategoryMegaMenu } from "@/components/browse/CategoryMegaMenu";
import { categorySearchHref, fetchCategoryTree, type CatalogNode } from "@/lib/catalog";

type NavItem = { name: string; href: string; hub?: string };

const mobileExtras: NavItem[] = [
  { name: "Saved", href: "/watchlist" },
  { name: "Deals", href: "/deals" },
  { name: "Sell", href: "/sell" },
];

export function CategoryNav() {
  const [open, setOpen] = useState<string | null>(null);
  const [categories, setCategories] = useState<CatalogNode[]>([]);

  useEffect(() => {
    fetchCategoryTree()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const items: NavItem[] = categories.map((cat) => ({
    name: cat.name,
    href: categorySearchHref(cat.id),
    hub: cat.slug,
  }));
  const liveGroup = categories.find((cat) => cat.slug === open);

  return (
    <nav
      className="relative border-b border-[#e7eef6] bg-white"
      onMouseLeave={() => setOpen(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(null);
      }}
    >
      <ul className="page-shell no-scrollbar hidden flex-nowrap items-center gap-x-4 overflow-x-auto py-3 text-[13.5px] text-[#0f1c3f] md:flex xl:justify-center xl:gap-x-5 2xl:gap-x-7">
        {items.map((item) => (
          <li key={item.name} onMouseEnter={() => setOpen(item.hub ?? null)}>
            <Link
              href={item.href}
              onClick={() => setOpen(null)}
              className={`whitespace-nowrap font-bold hover:text-[#3665f3] hover:underline ${
                open === (item.hub ?? null) ? "text-[#3665f3] underline" : ""
              }`}
            >
              {item.name}
            </Link>
          </li>
        ))}
      </ul>

      <ul className="page-shell no-scrollbar flex gap-5 overflow-x-auto py-2.5 text-[13px] text-[#0f1c3f] md:hidden">
        {[...items, ...mobileExtras].map((item) => (
          <li key={item.name} className="shrink-0">
            <Link href={item.href} className="whitespace-nowrap font-bold">
              {item.name}
            </Link>
          </li>
        ))}
      </ul>

      {liveGroup ? (
        <div className="absolute left-0 right-0 top-full z-50 hidden md:block">
          <div className="page-shell border-t border-[#eee] bg-white pb-5 pt-3 shadow-[0_16px_40px_-24px_rgba(15,28,63,0.35)]">
            <CategoryMegaMenu category={liveGroup} onNavigate={() => setOpen(null)} />
          </div>
        </div>
      ) : null}
    </nav>
  );
}
