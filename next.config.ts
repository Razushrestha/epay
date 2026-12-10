import type { NextConfig } from "next";

// Server-side rewrite target only. Never use the public site URL here or /api/v1
// loops back to Next and password-reset fetch returns HTML (phones then show
// "temporarily unavailable").
const apiOrigin = (process.env.API_PROXY_TARGET || "http://127.0.0.1:4000").replace(/\/$/, "");

function hostPattern(raw?: string) {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return {
      protocol: (parsed.protocol.replace(":", "") === "http" ? "http" : "https") as "http" | "https",
      hostname: parsed.hostname,
      pathname: "/**" as const,
    };
  } catch {
    return null;
  }
}

const cdnPrefix = (process.env.NEXT_PUBLIC_CDN_URL || "").replace(/\/$/, "");
const remotePatterns = [
  { protocol: "https" as const, hostname: "images.unsplash.com" },
  hostPattern(process.env.NEXT_PUBLIC_CDN_URL),
  hostPattern(process.env.CDN_PUBLIC_URL),
  hostPattern(process.env.AWS_ENDPOINT_URL_S3),
].filter(Boolean) as { protocol: "http" | "https"; hostname: string; pathname?: `/${string}` }[];

/**
 * Content-Security-Policy for the website (production only: dev hot reload needs eval/websockets).
 * Next.js emits inline bootstrap scripts, so script-src keeps 'unsafe-inline'. This policy still blocks
 * plugins, <base> hijacking, framing by other sites, and data leaving to unlisted hosts via fetch/XHR.
 * Hosts below are the social sign-in providers used by SocialSignIn.tsx.
 */
const getpayHosts =
  "https://minio.finpos.global https://minio-getpay.nchl.com.np https://uat-bank-getpay.nchl.com.np https://ecom-getpay.nchl.com.np https://*.nchl.com.np https://*.finpos.global https://testflex.cybersource.com https://flex.cybersource.com https://*.cybersource.com https://*.cardinalcommerce.com https://songbird.cardinalcommerce.com https://songbirdstag.cardinalcommerce.com https://centinelapistag.cardinalcommerce.com https://centinelapi.cardinalcommerce.com https://*.visa.com https://*.mastercard.com https://*.cdn.mastercard.com https://*.ic3.com";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com https://appleid.cdn-apple.com https://connect.facebook.net ${getpayHosts}`,
  `style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com ${getpayHosts}`,
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  `connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com https://graph.facebook.com https://www.facebook.com https://appleid.apple.com ${getpayHosts}`,
  `frame-src 'self' https://accounts.google.com https://appleid.apple.com https://www.facebook.com https://staticxx.facebook.com https://www.openstreetmap.org https://*.openstreetmap.org ${getpayHosts}`,
  `child-src 'self' blob: ${getpayHosts}`,
  `form-action 'self' ${getpayHosts}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self' https://*.nchl.com.np https://*.cybersource.com https://*.cardinalcommerce.com https://*.finpos.global",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Content-Security-Policy", value: cspDirectives }]
    : []),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const browserCacheOn = process.env.ENABLE_BROWSER_CACHE !== "0";

const htmlHeaders = browserCacheOn
  ? [{ key: "Cache-Control", value: "private, max-age=0, must-revalidate" }]
  : [
      { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
      { key: "Pragma", value: "no-cache" },
      { key: "Expires", value: "0" },
      { key: "Surrogate-Control", value: "no-store" },
    ];

const staticAssetHeaders = browserCacheOn
  ? [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]
  : htmlHeaders;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders, ...htmlHeaders] },
      { source: "/_next/static/:path*", headers: [...securityHeaders, ...staticAssetHeaders] },
    ];
  },
  assetPrefix: cdnPrefix || undefined,
  images: {
    remotePatterns,
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.meroauction.com" }],
        destination: "https://meroauction.com/:path*",
        permanent: true,
      },
      { source: "/help/buyer-protection", destination: "/buyer-protection", permanent: false },
      { source: "/forgot", destination: "/forgot-password", permanent: false },
      { source: "/auth/forgot", destination: "/forgot-password", permanent: false },
      { source: "/auth/reset", destination: "/reset", permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
