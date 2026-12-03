import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import BrandLogo from "@/components/BrandLogo";
import { ImageOrbit } from "@/components/media/ImageOrbit";

const loginOrbitImages = [
  "/categories/trend-laptop.jpg",
  "/categories/trend-headphones.jpg",
  "/categories/fashion-shoes.jpg",
  "/categories/trend-phone.jpg",
  "/categories/trend-watch.jpg",
];

export const metadata: Metadata = {
  title: "Sign in | MeroAuction",
  description: "Sign in to your MeroAuction account to bid, buy and sell.",
};

const features = [
  {
    label: "Secure & Trusted",
    icon: (
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.4 7.5 9.5 4.4-1.1 7.5-4.9 7.5-9.5V6L12 3Zm-2.6 9.2 2 2 3.6-4" />
    ),
  },
  {
    label: "Fast & Easy Access",
    icon: <path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8Z" />,
  },
  {
    label: "Global Marketplace",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9S14.6 18.4 12 21c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3Z" />
      </>
    ),
  },
  {
    label: "Millions of Happy Users",
    icon: (
      <>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M2.8 20c.4-3.5 3-5.5 6.2-5.5s5.8 2 6.2 5.5" />
        <circle cx="17.2" cy="9.5" r="2.5" />
        <path d="M17.5 14.3c2.2.2 3.8 1.8 4.1 4.2" />
      </>
    ),
  },
];

export default function LoginPage() {
  return (
    <main className="auth-lock grid min-h-dvh overflow-y-auto bg-[#f4f8fd] lg:h-dvh lg:grid-cols-2 lg:overflow-hidden">
      <section className="hero-bg relative hidden overflow-hidden lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-10 h-56 w-56 rounded-full bg-white/45" />
        <div aria-hidden className="pointer-events-none absolute -bottom-16 left-8 h-44 w-44 rounded-full bg-[#08c4a6]/15" />

        <div className="relative z-10 px-10 pt-7 xl:px-14 xl:pt-8">
          <Link href="/" aria-label="MeroAuction home" className="w-fit">
            <BrandLogo priority className="h-12" />
          </Link>

          <div className="mt-6 max-w-[420px] xl:mt-7">
            <h2 className="text-[40px] font-extrabold leading-[1.02] tracking-tight text-[#0f1c3f] xl:text-[46px]">
              Welcome Back!
            </h2>
            <p className="mt-0.5 bg-gradient-to-r from-[#08c4a6] to-[#3665f3] bg-clip-text text-[36px] font-extrabold leading-[1.05] tracking-tight text-transparent xl:text-[42px]">
              Let&apos;s get you going.
            </p>
            <p className="mt-3 text-[13.5px] leading-relaxed text-[#4b566b]">
              Sign in to your MeroAuction account and explore a world of products, services and
              opportunities.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-6">
          <ImageOrbit images={loginOrbitImages} airy className="h-[380px] w-[380px] xl:h-[420px] xl:w-[420px]" />
        </div>

        <ul className="relative z-10 mx-10 mb-6 flex max-w-[560px] items-start rounded-2xl border border-white/80 bg-white/70 px-2 py-3 shadow-[0_10px_30px_-16px_rgba(15,40,80,0.35)] backdrop-blur-xl xl:mx-14">
            {features.map((f, i) => (
              <li
                key={f.label}
                className={`flex flex-1 flex-col items-center px-1.5 text-center ${
                  i > 0 ? "border-l border-white/70" : ""
                }`}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#3665f3"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  {f.icon}
                </svg>
                <span className="mt-1.5 text-[11px] font-semibold leading-snug text-[#0f1c3f]">
                  {f.label}
                </span>
              </li>
            ))}
          </ul>
      </section>

      <section className="relative flex h-full min-h-0 flex-col overflow-hidden">
        <svg
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full"
          aria-hidden
        >
          <path
            d="M0 110 C 140 60, 260 160, 400 110 S 540 40, 600 80 L600 180 L0 180 Z"
            fill="#dbe9fb"
            fillOpacity="0.55"
          />
        </svg>

        <header className="relative z-10 flex shrink-0 items-center justify-between px-5 py-4 sm:px-8 lg:justify-end">
          <Link href="/" aria-label="MeroAuction home" className="lg:hidden">
            <BrandLogo className="h-10" />
          </Link>
          <p className="flex items-center gap-3 text-[13px] text-[#4b566b]">
            <span className="hidden sm:inline">Don&apos;t have an account?</span>
            <Link
              href="/register"
              className="rounded-full border border-[#3665f3] bg-white/80 px-4 py-1.5 text-[13px] font-semibold text-[#3665f3] transition hover:bg-[#3665f3] hover:text-white"
            >
              Create account
            </Link>
          </p>
        </header>

        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-5 pb-4 sm:px-8">
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
