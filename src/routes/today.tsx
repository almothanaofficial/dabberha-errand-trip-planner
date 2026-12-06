import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Plus } from "lucide-react";

import { btnClass, Card, CatIcon, EmptyState } from "@/components/app/ui";
import { minutesWord, sar, stopsWord, toAr } from "@/lib/format";
import { CATS } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/today")({
  head: () => seo("مشوارك اليوم", "تابع محطات مشوارك وكمّل من وين ما وقفت."),
  component: Today,
});

function Today() {
  const { stops, tripIndex } = useApp();
  if (!stops || tripIndex === null) {
    return <EmptyState text="ما عندك مشوار شغّال اليوم." to="/new" cta="دبّر مشوار جديد" />;
  }
  const next = stops[Math.min(tripIndex, stops.length - 1)];
  if (!next) return null;

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <div>
        <h1 className="text-[26px] font-bold">مشوارك اليوم</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {stopsWord(stops.length)} · {stops.map((s) => CATS[s.cat].short).join("، ")}
        </p>
      </div>

      <section className="rounded-[24px] bg-primary p-5 text-primary-foreground">
        <div className="text-xs font-medium text-lime">
          المحطة الجاية · {toAr(tripIndex + 1)} من {toAr(stops.length)}
        </div>
        <h2 className="mt-1 text-2xl font-bold">{next.name}</h2>
        <p className="mt-1 text-sm opacity-85">
          باقي لك {minutesWord(next.drive)} · {toAr((next.drive * 0.2).toFixed(1))} كم
        </p>
        <div className="mt-4 flex gap-1.5" aria-hidden>
          {stops.map((s, i) => (
            <span key={s.stopId} className={cn("h-1.5 flex-1 rounded-full", i <= tripIndex ? "bg-lime" : "bg-primary-foreground/25")} />
          ))}
        </div>
        <Link to="/drive" className={btnClass("lime", "mt-4")}>
          كمّل المشوار <ArrowLeft className="size-5" aria-hidden />
        </Link>
      </section>

      <Card className="p-2">
        <ol className="divide-y divide-card-border">
          {stops.map((s, i) => {
            const state = i < tripIndex ? "done" : i === tripIndex ? "next" : "later";
            return (
              <li key={s.stopId} className="flex items-center gap-3 px-2 py-3">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold",
                    state === "done" ? "bg-primary text-lime" : state === "next" ? "bg-lime" : "bg-soft text-muted-foreground",
                  )}
                >
                  {state === "done" ? <Check className="size-4" aria-hidden /> : toAr(i + 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("truncate font-bold", state === "done" && "text-muted-foreground line-through")}>{s.name}</div>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <CatIcon cat={s.cat} className="size-3" /> {CATS[s.cat].short} · {sar(s.price)}
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
                    state === "next" ? "bg-lime-light" : "text-muted-foreground",
                  )}
                >
                  {state === "done" ? "✓ خلّصت" : state === "next" ? "الجاية" : "بعدين"}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>

      <Link to="/new" className="flex min-h-11 items-center justify-center gap-1.5 text-[15px] font-bold">
        <Plus className="size-4" aria-hidden /> دبّر مشوار جديد
      </Link>
    </main>
  );
}
