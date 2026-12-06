import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ArrowLeft, Check, Plus } from "lucide-react";

import { btnClass, Card, CatIcon, Loading } from "@/components/app/ui";
import { currentTripQuery, stopCats, stopItems } from "@/lib/db";
import { minutesWord, num, sar, stopsWord, toAr } from "@/lib/format";
import { asCat, CATS } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/today")({
  head: () => seo("مشوارك اليوم", "تابع محطات مشوارك وكمّل من وين ما وقفت."),
  component: Today,
});

function Today() {
  const { data: trip, isPending } = useQuery(currentTripQuery);
  if (isPending) return <Loading />;
  // No trip on the road: this tab opens a new request instead.
  if (!trip || trip.status !== "in_progress" || trip.trip_stops.length === 0) return <Navigate to="/new" replace />;

  const stops = trip.trip_stops;
  const step = Math.min(trip.current_step, stops.length - 1);
  const next = stops[step];
  if (!next) return null;

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <div>
        <h1 className="text-[26px] font-bold">مشوارك اليوم</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {stopsWord(stops.length)} · {[...new Set(stops.flatMap((s) => stopCats(trip, s)))].map((c) => CATS[c].short).join("، ")}
        </p>
      </div>

      <section className="rounded-[24px] bg-primary p-5 text-primary-foreground">
        <div className="text-xs font-medium text-lime">
          المحطة الجاية · {toAr(step + 1)} من {toAr(stops.length)}
        </div>
        <h2 className="mt-1 text-2xl font-bold">{next.name}</h2>
        <p className="mt-1 text-sm opacity-85">
          باقي لك {minutesWord(next.drive_min)} · {num(next.drive_km)} كم
        </p>
        <div className="mt-4 flex gap-1.5" aria-hidden>
          {stops.map((s, i) => (
            <span key={s.id} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-lime" : "bg-primary-foreground/25")} />
          ))}
        </div>
        <Link to="/drive" className={btnClass("lime", "mt-4")}>
          كمّل المشوار <ArrowLeft className="size-5" aria-hidden />
        </Link>
      </section>

      <Card className="p-2">
        <ol className="divide-y divide-card-border">
          {stops.map((s, i) => {
            const state = i < step ? "done" : i === step ? "next" : "later";
            return (
              <li key={s.id} className="flex items-center gap-3 px-2 py-3">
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
                    <CatIcon cat={asCat(s.category)} className="size-3" /> {stopItems(trip, s)} · {sar(s.est_cost_sar)}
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
