import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import wordmarkWhite from "@/assets/dabberha-wordmark-white.svg.asset.json";
import { MapArt, type MapPoint } from "@/components/app/map-art";
import { btnClass } from "@/components/app/ui";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "دبّرها | DABBERHA — مشاويرك علينا، ووقتك لك." },
      { name: "description", content: "اكتب مشاويرك بكلامك، ونرتّبها لك داخل وقتك وميزانيتك." },
      { property: "og:title", content: "دبّرها | DABBERHA" },
      { property: "og:description", content: "مشاويرك علينا، ووقتك لك." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Start,
});

const POINTS: MapPoint[] = [
  { x: 70, y: 150 },
  { x: 325, y: 205, cat: "gift" },
  { x: 150, y: 262, cat: "coffee" },
  { x: 318, y: 345, cat: "supermarket" },
];

const LABELS = [
  { i: 1, text: "هدية لأمي", price: "٨٠ ر.س" },
  { i: 2, text: "كوفي", price: "٢٥ ر.س" },
  { i: 3, text: "حليب وبيض وخبز", price: "٣٥ ر.س" },
];

function Start() {
  return (
    <main className="flex min-h-dvh flex-col">
      <MapArt h={410} points={POINTS} smooth className="rounded-b-[36px]">
        <img
          src={wordmarkWhite.url}
          alt="دبّرها DABBERHA"
          width={684}
          height={296}
          fetchPriority="high"
          className="absolute end-auto start-5 top-7 h-[68px] w-auto"
        />
        {LABELS.map(({ i, text, price }) => {
          const p = POINTS[i];
          if (!p) return null;
          return (
            <span
              key={i}
              className="absolute -translate-x-full -translate-y-1/2 whitespace-nowrap rounded-full bg-card px-3 py-1.5 text-[12px] font-bold shadow-float"
              style={{ left: `calc(${(p.x / 400) * 100}% - 24px)`, top: `${(p.y / 410) * 100}%` }}
            >
              {text} <span className="font-medium text-muted-foreground">{price}</span>
            </span>
          );
        })}
      </MapArt>

      <div className="relative z-10 mx-5 -mt-10 grid grid-cols-3 rounded-[24px] bg-card px-2 py-4 text-center shadow-float">
        {[
          ["٣", "محطات"],
          ["١ س ٣٥ د", "المدة"],
          ["١٤٠ ر.س", "التكلفة"],
        ].map(([value, label]) => (
          <div key={label}>
            <div className="text-xl font-bold">{value}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-1 flex-col px-5 pb-6 pt-8">
        <h1 className="text-[34px] font-bold leading-[1.35]">
          مشاويرك علينا،
          <br />
          <span className="lime-underline">ووقتك لك.</span>
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          اكتب مشاويرك بكلامك، ونرتّبها لك داخل وقتك وميزانيتك.
        </p>
        <div className="mt-auto space-y-2 pt-8">
          <Link to="/home" className={btnClass("primary")}>
            ابدأ <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <Link to="/auth" className="flex min-h-11 items-center justify-center text-[15px] font-bold">
            عندي حساب؟ سجّل دخول
          </Link>
        </div>
      </div>
    </main>
  );
}
