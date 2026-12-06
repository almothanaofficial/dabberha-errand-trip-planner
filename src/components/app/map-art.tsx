import { Home } from "lucide-react";
import type { ReactNode } from "react";

import { toAr } from "@/lib/format";
import type { Cat } from "@/lib/planner";
import { cn } from "@/lib/utils";

import { CAT_ICONS } from "./ui";

export interface MapPoint {
  x: number;
  y: number;
  /** omitted for the home pin */
  cat?: Cat;
}

type XY = { x: number; y: number };

function PinIcon({ cat }: { cat: Cat }) {
  const Icon = CAT_ICONS[cat];
  return <Icon x={-8} y={-8} width={16} height={16} color="var(--foreground)" aria-hidden />;
}

function pathD(pts: XY[], smooth: boolean) {
  const first = pts[0];
  if (!first) return "";
  let d = `M${first.x} ${first.y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (!p1 || !p2) continue;
    if (!smooth) {
      d += ` L${p2.x} ${p2.y}`;
      continue;
    }
    const p0 = pts[i - 1] ?? p1;
    const p3 = pts[i + 2] ?? p2;
    d += ` C${p1.x + (p2.x - p0.x) / 4} ${p1.y + (p2.y - p0.y) / 4} ${p2.x - (p3.x - p1.x) / 4} ${p2.y - (p3.y - p1.y) / 4} ${p2.x} ${p2.y}`;
  }
  return d;
}

/** Stylised dark-green map with a lime route. First point is home, the rest are numbered stops. */
export function MapArt({
  w = 400,
  h,
  points,
  smooth = false,
  solidUntil,
  active,
  fill = false,
  className,
  children,
}: {
  w?: number;
  h: number;
  points: MapPoint[];
  smooth?: boolean;
  /** index of the last point reached by the solid line; the rest is dotted */
  solidUntil?: number;
  /** index of the point to highlight */
  active?: number;
  /** cover the parent instead of keeping the drawing's own proportions */
  fill?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const cut = solidUntil ?? points.length - 1;
  const solid = pathD(points.slice(0, cut + 1), smooth);
  const dotted = pathD(points.slice(cut), smooth);
  const blocks: XY[] = [];
  for (let y = -30; y < h; y += 104) for (let x = -30; x < w; x += 104) blocks.push({ x, y });

  return (
    <div
      className={cn("relative overflow-hidden bg-map", className)}
      style={fill ? undefined : { aspectRatio: `${w} / ${h}` }}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
        role="img"
        aria-label="خريطة توضيحية لمسار المشوار"
      >
        {blocks.map((b) => (
          <rect key={`${b.x}-${b.y}`} x={b.x} y={b.y} width="90" height="90" rx="14" fill="var(--map-block)" opacity="0.55" />
        ))}
        <g stroke="var(--map-road)" strokeLinecap="round" fill="none" opacity="0.8">
          <path d={`M-20 ${h * 0.34} L${w + 20} ${h * 0.18}`} strokeWidth="12" />
          <path d={`M${w * 0.36} -20 L${w * 0.52} ${h + 20}`} strokeWidth="10" />
          <path d={`M-20 ${h * 0.72} L${w + 20} ${h * 0.86}`} strokeWidth="8" />
        </g>
        <path d={solid} stroke="var(--lime)" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.22" />
        <path d={solid} stroke="var(--lime)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {cut < points.length - 1 && (
          <path d={dotted} stroke="var(--lime)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 10" fill="none" />
        )}
        {points.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y})`}>
            {p.cat ? (
              <>
                {active === i && <circle r="24" fill="var(--lime)" opacity="0.28" />}
                <circle r="15" fill="var(--lime)" stroke="var(--map)" strokeWidth="2.5" />
                <PinIcon cat={p.cat} />
                <circle cx="12" cy="-12" r="7.5" fill="var(--card)" />
                <text x="12" y="-8.6" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--foreground)">
                  {toAr(i)}
                </text>
              </>
            ) : (
              <>
                <circle r="13" fill="var(--card)" />
                <Home x={-7} y={-7} width={14} height={14} color="var(--primary)" aria-hidden />
              </>
            )}
          </g>
        ))}
      </svg>
      {children}
    </div>
  );
}

const LAYOUTS: Record<"wide" | "tall", XY[]> = {
  wide: [
    { x: 78, y: 48 },
    { x: 196, y: 72 },
    { x: 268, y: 140 },
    { x: 112, y: 208 },
    { x: 214, y: 232 },
    { x: 330, y: 214 },
  ],
  tall: [
    { x: 92, y: 200 },
    { x: 232, y: 262 },
    { x: 306, y: 410 },
    { x: 136, y: 530 },
    { x: 250, y: 580 },
    { x: 96, y: 400 },
  ],
};

/** Places home plus the given stops on a fixed demo layout. */
export function routePoints(cats: Cat[], layout: "wide" | "tall"): MapPoint[] {
  const spots = LAYOUTS[layout];
  const points: MapPoint[] = [];
  const home = spots[0];
  if (home) points.push(home);
  cats.forEach((cat, i) => {
    const spot = spots[1 + (i % (spots.length - 1))];
    if (spot) points.push({ ...spot, cat });
  });
  return points;
}
