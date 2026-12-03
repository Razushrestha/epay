"use client";

import { useEffect, useRef, useState } from "react";

export function isBannerVideo(url: string | null | undefined) {
  return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(String(url || ""));
}

export function BannerMedia({
  src,
  alt = "",
  className = "h-full w-full object-cover",
  poster,
}: {
  src: string;
  alt?: string;
  className?: string;
  poster?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(src);

  useEffect(() => {
    setCurrent(src);
  }, [src]);

  useEffect(() => {
    const node = videoRef.current;
    if (!node) return;
    node.muted = true;
    const play = () => node.play().catch(() => undefined);
    play();
    node.addEventListener("canplay", play);
    return () => node.removeEventListener("canplay", play);
  }, [current]);

  if (isBannerVideo(current)) {
    return (
      <video
        ref={videoRef}
        src={current}
        poster={poster}
        className={className}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-label={alt || "Advertisement"}
        onError={() => {
          if (current !== "/ads/leaderboard-1696x120.mp4") setCurrent("/ads/leaderboard-1696x120.mp4");
        }}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={current} alt={alt} className={className} />
  );
}
