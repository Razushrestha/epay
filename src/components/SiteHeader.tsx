import Link from "next/link";
import { CategoryMenu } from "@/components/CategoryMenu";
import { CategoryNav } from "@/components/CategoryNav";
import { AccountLinks } from "@/components/account/AccountLinks";
import { HeaderSearch } from "@/components/HeaderSearch";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { HeaderIcons } from "@/components/commerce/HeaderIconsGate";
import BrandLogo from "@/components/BrandLogo";

function UtilityIcon({ name }: { name: "truck" | "returns" | "shield" | "globe" }) {
  const props = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className: "shrink-0",
  };
  if (name === "truck") {
    return (
      <svg {...props}>
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <path d="M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </svg>
    );
  }
  if (name === "returns") {
    return (
      <svg {...props}>
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
      </svg>
    );
  }
  if (name === "shield") {
    return (
      <svg {...props}>
        <path d="M20 13c0 5-3.5 7.5-8 10-4.5-2.5-8-5-8-10V6l8-3 8 3z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="bg-white">
      {/* ── utility strip ─────────────────────────────── */}
      <div className="border-b border-[#e7eef6] bg-[#f4f8fd]">
        <div className="page-shell flex items-center justify-between gap-3 py-2.5 text-[12px] leading-none text-[#5b6780] sm:py-3 sm:text-[13px]">
          <div className="hidden min-w-0 items-center gap-4 sm:flex">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <UtilityIcon name="truck" />
              Delivery across Nepal NPR 200
            </span>
            <span className="hidden text-[#c9d8ff] md:inline">|</span>
            <Link href="/resolution" className="hidden items-center gap-1.5 hover:text-[#3665f3] hover:underline md:inline-flex">
              <UtilityIcon name="returns" />
              30-day returns
            </Link>
            <span className="hidden text-[#c9d8ff] lg:inline">|</span>
            <Link href="/buyer-protection" className="hidden items-center gap-1.5 hover:text-[#3665f3] hover:underline lg:inline-flex">
              <UtilityIcon name="shield" />
              Buyer protection
            </Link>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3 font-bold sm:gap-4">
            <button className="flex items-center gap-1.5 hover:underline">
              <UtilityIcon name="globe" />
              Nepal (NPR)
            </button>
            <Link href="/deals" className="hidden hover:text-[#3665f3] hover:underline md:inline">Deals</Link>
            <Link href="/sell" className="hidden text-[#0f1c3f] hover:text-[#3665f3] hover:underline md:inline">Sell</Link>
            <AccountLinks />
          </div>
        </div>
      </div>

      {/* ── main bar ──────────────────────────────────── */}
      <div className="page-shell grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 pb-3 pt-3.5 md:flex md:gap-5 md:pb-3.5 md:pt-4">
        <Link href="/" className="col-start-1 row-start-1 flex shrink-0 items-center" aria-label="MeroAuction home">
          <BrandLogo priority className="h-9 sm:h-10 md:h-11 lg:h-12" />
        </Link>

        <CategoryMenu />

        <div className="col-span-3 row-start-2 min-w-0 md:col-auto md:row-auto md:flex-1">
          <HeaderSearch />
        </div>

        <div className="col-start-3 row-start-1 ml-0 flex shrink-0 items-center gap-4 sm:gap-5 md:ml-2 md:gap-6">
          <NotificationBell />
          <HeaderIcons />
        </div>
      </div>

      <CategoryNav />
    </header>
  );
}
