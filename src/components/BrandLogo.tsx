import Image from "next/image";

/** Full MeroAuction lockup (gavel + wordmark + Bid · Buy · Grow). */
export const BRAND_LOGO_SRC = "/meroauction-logo.png";

export default function BrandLogo({
  className = "h-10",
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={BRAND_LOGO_SRC}
      alt="MeroAuction"
      width={1400}
      height={478}
      priority={priority}
      className={`inline-block w-auto max-w-[min(240px,72vw)] object-contain object-left ${className}`}
    />
  );
}
