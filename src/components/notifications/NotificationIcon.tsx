import type { NoticeIcon } from "@/lib/notification-style";

function Path({ d }: { d: string }) {
  return <path d={d} />;
}

const PATHS: Record<NoticeIcon, string> = {
  bell: "M6 9a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8ZM10 20a2 2 0 0 0 4 0",
  gavel: "m14 13 7 7M4 14l6-6 5 5-6 6zM9 4l3 3",
  cart: "M6 6h15l-1.5 9h-12zM6 6 5 3H2M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  package: "M21 8 12 3 3 8v8l9 5 9-5zM12 13V3M3.5 8.5 12 13l8.5-4.5",
  check: "M20 6 9 17l-5-5",
  message: "M4 5h16v12H7l-3 3z",
  shield: "M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6z",
  wallet: "M3 7h18v12H3zM3 7c0-2 1.5-3 3-3h12M16 13h4",
  alert: "M12 9v4M12 17h.01M10.3 5.5 3.8 17a2 2 0 0 0 1.7 3h13a2 2 0 0 0 1.7-3L13.7 5.5a2 2 0 0 0-3.4 0Z",
  star: "M12 3l2.4 6.6H21l-5.2 4 2 6.4L12 16.8 6.2 20l2-6.4L3 9.6h6.6z",
  tag: "M20 13 11 4H4v7l9 9 7-7Z",
  id: "M4 5h16v14H4zM8 10h8M8 14h5",
};

export function NotificationIcon({
  icon,
  bg,
  fg,
  size = 40,
}: {
  icon: NoticeIcon;
  bg: string;
  fg: string;
  size?: number;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-2xl"
      style={{ width: size, height: size, background: bg, color: fg }}
      aria-hidden
    >
      <svg width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <Path d={PATHS[icon] || PATHS.bell} />
      </svg>
    </span>
  );
}
