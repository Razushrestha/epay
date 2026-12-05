"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brandSearchHref, fetchBrands, type CatalogBrand } from "@/lib/catalog";

/** Brand chips that open the same live listing feed sellers publish into. */
export function ShopByBrand() {
  const [brands, setBrands] = useState<CatalogBrand[]>([]);

  useEffect(() => {
    fetchBrands(18)
      .then(setBrands)
      .catch(() => setBrands([]));
  }, []);

  if (!brands.length) return null;

  return (
    <section className="page-shell pt-6" aria-labelledby="brands-heading">
      <div className="flex items-end justify-between gap-3">
        <h2 id="brands-heading" className="text-[20px] font-extrabold tracking-tight text-[#0f1c3f] sm:text-[22px]">
          Shop by brand
        </h2>
        <Link href="/search" className="shrink-0 text-[13px] font-medium text-[#3665f3] hover:underline">
          All listings →
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {brands.map((brand) => (
          <Link
            key={brand.id}
            href={brandSearchHref(brand.id)}
            className="rounded-full border border-[#e7eef6] bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#0f1c3f] hover:border-[#3665f3] hover:text-[#3665f3]"
          >
            {brand.name}
          </Link>
        ))}
      </div>
    </section>
  );
}
