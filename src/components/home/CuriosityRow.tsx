import Image from "next/image";
import Link from "next/link";
import { curiosityTiles } from "@/lib/home-data";

/** Product photos sit directly under the banner, overflowing the edges like the eBay home strip. */
export function CuriosityRow() {
  return (
    <section className="pt-6 sm:pt-7" aria-labelledby="curiosity-heading">
      <div className="page-shell">
        <h2 id="curiosity-heading" className="text-[22px] font-extrabold tracking-tight text-[#0f1c3f] sm:text-[26px]">
          The future in your hands
        </h2>
      </div>
      <div className="page-shell mt-3 sm:mt-4">
        <div className="flex gap-2 sm:gap-3">
          {curiosityTiles.map((item, index) => (
            <Link
              key={`${item.name}-${index}`}
              href={item.href}
              className="relative aspect-[4/5] min-w-0 flex-1 overflow-hidden rounded-[18px]"
            >
              <Image src={item.img} alt={item.name} fill sizes="160px" className="object-cover" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
