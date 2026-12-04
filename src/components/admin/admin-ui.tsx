import { accountStatusTag } from "@/lib/account-status";

export function money(value: number | string | null | undefined) {
  return `NPR ${Math.round(Number(value || 0)).toLocaleString("en-US")}`;
}

export function when(iso?: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function clock(iso?: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return `Today, ${time}`;
  if (d.toDateString() === yest.toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${time}`;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function longDate(d = new Date()) {
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}

export function StatusPill({ status }: { status: string }) {
  const account = accountStatusTag(status);
  if (account) {
    return (
      <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${account.className}`}>
        {account.label}
      </span>
    );
  }
  const key = status.replace(/_/g, " ");
  const tone =
    /complete|deliver|approved|positive|paid|verified/.test(status)
      ? "bg-[#e8f8ee] text-[#159947]"
      : /process|ship/.test(status)
        ? "bg-[#eef3ff] text-[#3665f3]"
        : /pend|draft|neutral|open|flag|additional|require|warn|warning/.test(status.toLowerCase())
          ? "bg-[#fff4d6] text-[#9a6700]"
          : /cancel|refund|suspend|reject|negative|removed|inactive/.test(status)
            ? "bg-[#fff5f5] text-[#b42318]"
            : "bg-[#f4f8fd] text-[#0f1c3f]";
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${tone}`}>
      {key}
    </span>
  );
}

type Pt = { x: number; y: number };

export function prettyStatus(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function compactNum(value: number) {
  const n = Math.abs(value);
  if (n === 0) return "0";
  if (n >= 1_000_000) {
    const v = value / 1_000_000;
    return `${v >= 10 ? Math.round(v) : Number(v.toFixed(1))}M`;
  }
  if (n >= 1000) {
    const v = value / 1000;
    return `${v >= 10 ? Math.round(v) : Number(v.toFixed(1))}K`;
  }
  return String(Math.round(value));
}

function curve(points: Pt[]) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

function toPoints(values: number[], w: number, h: number, padX = 2, padY = 6): Pt[] {
  const max = Math.max(...values, 1);
  return values.map((v, i) => ({
    x: padX + (values.length <= 1 ? w / 2 : (i / (values.length - 1)) * (w - padX * 2)),
    y: h - padY - (v / max) * (h - padY * 2),
  }));
}

export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const pts = toPoints(values.length ? values : [0, 0], 100, 40);
  const d = curve(pts);
  return (
    <svg viewBox="0 0 100 40" className="h-11 w-[92px] shrink-0" aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

export function LineChart({
  labels,
  series,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[]; fill?: boolean }[];
}) {
  const w = 640;
  const h = 228;
  const dual = series.length > 1;
  const pad = { l: dual ? 40 : 48, r: dual ? 40 : 20, t: 16, b: 34 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const leftMax = Math.max(...(series[0]?.values ?? [0]), 1);
  const rightMax = Math.max(...(series[1]?.values ?? [0]), 1);
  function x(i: number) {
    return pad.l + (labels.length <= 1 ? innerW / 2 : (i / Math.max(labels.length - 1, 1)) * innerW);
  }
  function yFor(values: number[], v: number) {
    const max = Math.max(...values, 1);
    return pad.t + innerH - (v / max) * innerH;
  }
  const grid = [0, 0.25, 0.5, 0.75, 1];
  const labelStep = labels.length > 8 ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-[220px] w-full overflow-visible" preserveAspectRatio="xMidYMid meet">
      {grid.map((g) => {
        const gy = pad.t + innerH - g * innerH;
        return (
          <g key={g}>
            <line x1={pad.l} x2={w - pad.r} y1={gy} y2={gy} stroke="#eef2f7" />
            <text x={pad.l - 8} y={gy + 4} textAnchor="end" fontSize="10" fill="#8a94a6">
              {compactNum(leftMax * g)}
            </text>
            {dual ? (
              <text x={w - pad.r + 8} y={gy + 4} textAnchor="start" fontSize="10" fill="#8a94a6">
                {compactNum(rightMax * g)}
              </text>
            ) : null}
          </g>
        );
      })}
      {series.map((s) => {
        const pts = s.values.map((v, i) => ({ x: x(i), y: yFor(s.values, v) }));
        const d = curve(pts);
        const last = pts[pts.length - 1];
        const area = `${d} L ${last?.x ?? 0} ${pad.t + innerH} L ${pts[0]?.x ?? 0} ${pad.t + innerH} Z`;
        return (
          <g key={s.name}>
            {s.fill ? <path d={area} fill={s.color} opacity="0.08" /> : null}
            <path d={d} fill="none" stroke={s.color} strokeWidth="2.8" strokeLinecap="round" />
            {last ? <circle cx={last.x} cy={last.y} r="4.5" fill={s.color} stroke="white" strokeWidth="2.5" /> : null}
          </g>
        );
      })}
      {labels.map((label, i) => {
        const last = i === labels.length - 1;
        const first = i === 0;
        if (!first && !last && i % labelStep !== 0) return null;
        return (
          <text
            key={label + i}
            x={x(i)}
            y={h - 8}
            textAnchor={first ? "start" : last ? "end" : "middle"}
            fontSize="10"
            fill="#8a94a6"
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
}

export function Donut({
  segments,
  total,
}: {
  segments: { label: string; value: number; color: string }[];
  total: number;
}) {
  const raw = segments.reduce((a, s) => a + s.value, 0);
  const sum = raw || 1;
  let acc = 0;
  const stops = raw
    ? segments.map((s) => {
        const start = (acc / sum) * 100;
        acc += s.value;
        const end = (acc / sum) * 100;
        return `${s.color} ${start}% ${end}%`;
      })
    : ["#e8eef6 0 100%"];
  return (
    <div className="flex min-w-0 flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-[150px] w-[150px] shrink-0">
        <div
          className="h-full w-full rounded-full"
          style={{ background: `conic-gradient(${stops.join(", ") || "#e8eef6 0 100%"})` }}
        />
        <div className="absolute inset-[26px] flex flex-col items-center justify-center rounded-full bg-white shadow-[inset_0_0_0_1px_#f3f6fb]">
          <p className="text-[22px] font-extrabold leading-none text-[#0f1c3f]">{total.toLocaleString()}</p>
          <p className="mt-1 text-[11px] text-[#8a94a6]">Total Orders</p>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2.5 text-[13px]">
        {segments.map((s) => (
          <li key={s.label} className="grid grid-cols-[12px_minmax(0,1fr)_auto_auto] items-center gap-2 text-[#3a4a66]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            <span className="truncate">{s.label}</span>
            <span className="tabular-nums text-[#8a94a6]">{Math.round((s.value / sum) * 100)}%</span>
            <span className="w-6 text-right font-semibold tabular-nums text-[#0f1c3f]">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Empty({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="text-[16px] font-bold text-[#0f1c3f]">{title}</p>
      <p className="mt-1 text-[13px] text-[#8a94a6]">{sub}</p>
    </div>
  );
}

export function lastDays(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (count - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}
