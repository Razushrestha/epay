import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { HideOnRoutes } from "@/components/HideOnRoutes";
import { CookieConsent } from "@/components/legal/CookieConsent";
import { SiteHeader } from "@/components/SiteHeader";
import { SupportChatWidget } from "@/components/support/SupportChatWidget";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MeroAuction: Bid, Buy, Grow",
  description:
    "Shop, bid, and sell in Nepal. Auctions, deals, and buyer protection on MeroAuction.",
  icons: {
    icon: "/meroauction-mark.png",
    apple: "/meroauction-mark.png",
  },
  other: {
    "cache-control": "no-store, no-cache, must-revalidate",
    pragma: "no-cache",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <HideOnRoutes routes={["/login", "/register", "/verify", "/forgot", "/forgot-password", "/reset", "/account", "/admin", "/checkout/getpay", "/payment/getpay"]}>
          <SiteHeader />
        </HideOnRoutes>
        {children}
        <HideOnRoutes routes={["/login", "/register", "/verify", "/forgot", "/forgot-password", "/reset", "/checkout/getpay", "/payment/getpay"]}>
          <CookieConsent />
        </HideOnRoutes>
        <HideOnRoutes
          routes={[
            "/login",
            "/register",
            "/verify",
            "/forgot",
            "/forgot-password",
            "/reset",
            "/checkout/getpay",
            "/payment/getpay",
            "/admin/login",
          ]}
        >
          <SupportChatWidget />
        </HideOnRoutes>
      </body>
    </html>
  );
}
