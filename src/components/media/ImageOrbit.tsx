"use client";

import Image from "next/image";
import { useState } from "react";

type ImageOrbitProps = {
  images: string[];
  paused?: boolean;
  className?: string;
  compact?: boolean;
  /** Wider spacing so cards do not sit on top of each other. */
  airy?: boolean;
};

export function ImageOrbit({
  images,
  paused: pausedProp,
  className = "",
  compact = false,
  airy = false,
}: ImageOrbitProps) {
  const [hovered, setHovered] = useState(false);
  const paused = pausedProp ?? hovered;
  const count = images.length;

  const cardClass = compact
    ? "hero-orbit-item relative h-[64px] w-[112px] overflow-hidden rounded-xl bg-white shadow ring-1 ring-black/[0.04]"
    : airy
      ? "hero-orbit-item relative h-[88px] w-[148px] overflow-hidden rounded-2xl bg-white shadow-[0_12px_28px_rgba(15,28,63,0.12)] ring-1 ring-black/[0.04]"
      : "hero-orbit-item relative h-[96px] w-[168px] overflow-hidden rounded-2xl bg-white shadow-[0_10px_24px_rgba(15,28,63,0.14)] ring-1 ring-black/[0.04] lg:h-[104px] lg:w-[184px]";

  return (
    <div
      className={`hero-orbit relative ${paused ? "is-paused" : ""} ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {images.map((src, i) => (
        <div
          key={`${src}-${i}`}
          className={cardClass}
          style={{
            ["--hero-angle" as string]: `${(360 / count) * i}deg`,
            ...(compact
              ? {
                  ["--hero-radius" as string]: "-78px",
                  marginLeft: "-56px",
                  marginTop: "-32px",
                }
              : airy
                ? {
                    ["--hero-radius" as string]: "-152px",
                    marginLeft: "-74px",
                    marginTop: "-44px",
                  }
                : {}),
          }}
        >
          <Image src={src} alt="" fill sizes={compact ? "112px" : airy ? "148px" : "184px"} className="object-cover object-center" />
        </div>
      ))}
    </div>
  );
}
