import Link from "next/link";
import { BuyShell } from "@/components/commerce/BuyShell";

export default function CookiesPage() {
  return (
    <BuyShell
      crumbs={[
        { href: "/", label: "Home" },
        { label: "Cookies" },
      ]}
      title="Cookies"
      body="How MeroAuction uses cookies to keep you signed in, remember your cart, and store cookie consent."
      aside={
        <Link href="/privacy" className="text-[13px] font-semibold text-[#3665f3] hover:underline">
          Privacy policy →
        </Link>
      }
    >
      <article className="nexlo-card mt-5 max-w-3xl space-y-4 p-5 text-[14px] leading-relaxed text-[#3a4a66] sm:p-6">
        <p>
          MeroAuction sets cookies on your device when you use the site. They are limited to this domain and are not sold
          to advertisers.
        </p>
        <p>
          <strong className="text-[#0f1c3f]">ma_auth</strong> is an HttpOnly sign-in cookie. It lasts 30 days if you choose
          Remember me, or 1 day otherwise. Clearing it or signing out ends that session.
        </p>
        <p>
          <strong className="text-[#0f1c3f]">ma_sid</strong> identifies a guest cart and watchlist until you sign in.
        </p>
        <p>
          <strong className="text-[#0f1c3f]">ma_consent</strong> stores that you accepted this cookie notice (version
          2026-10-15).
        </p>
        <p>
          Hashed website files and listing photos may be cached in your browser so pages load faster. Auction prices and
          account pages are always fetched fresh.
        </p>
      </article>
    </BuyShell>
  );
}
