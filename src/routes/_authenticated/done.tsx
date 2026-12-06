import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Btn, Card, EmptyState, Loading } from "@/components/app/ui";
import { currentTripQuery, finishTrip, useRun } from "@/lib/db";
import { digitsOnly, dur, parseNum, sar, stopsWord, toAr } from "@/lib/format";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/done")({
  head: () => seo("خلّصت مشاويرك!", "ملخص رحلتك: الوقت، الباقي من ميزانيتك، وكم صرفت فعلًا."),
  component: Done,
});

function Done() {
  const app = useApp();
  const navigate = useNavigate();
  const run = useRun();
  const { data: trip, isPending } = useQuery(currentTripQuery);
  const [spent, setSpent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Prefill with our estimate once the trip has loaded.
  useEffect(() => {
    if (trip && spent === null) setSpent(toAr(Math.round(trip.est_cost_sar)));
  }, [trip, spent]);

  if (isPending) return <Loading />;
  if (!trip || trip.status !== "in_progress") {
    return <EmptyState text="ما فيه رحلة نحفظها." to="/home" cta="ارجع للرئيسية" />;
  }
  const value = spent ?? "";
  const left = trip.budget_sar - parseNum(value);

  return (
    <main className="flex min-h-dvh flex-col px-5 pb-5 pt-16 text-center">
      <span className="mx-auto grid size-[104px] place-items-center rounded-[30px] bg-lime-light">
        <img src="/logo-icon.png" alt="شعار دبّرها" width={256} height={256} className="size-[72px]" />
      </span>
      <h1 className="mt-6 text-[28px] font-bold">خلّصت مشاويرك!</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {stopsWord(trip.trip_stops.length)} في رحلة وحدة، والباقي من وقتك لك.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Card>
          <div className="text-xs text-muted-foreground">وقت الرحلة</div>
          <div className="mt-1 text-xl font-bold">{dur(trip.total_minutes)}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted-foreground">{trip.budget_sar <= 0 ? "ميزانيتك" : left < 0 ? "فوق ميزانيتك" : "الباقي من ميزانيتك"}</div>
          <div className={cn("mt-1 text-xl font-bold", trip.budget_sar > 0 && left < 0 && "text-[17px] text-destructive")}>
            {trip.budget_sar <= 0 ? "مفتوحة" : left < 0 ? `تجاوزت بـ ${sar(-left)}` : sar(left)}
          </div>
        </Card>
      </div>

      <Card className="mt-3 text-start">
        <h2 className="text-[17px] font-bold">كم صرفت فعلًا؟</h2>
        <div className="mt-3 flex h-[54px] items-center rounded-[18px] border-[1.5px] border-border bg-card px-4 focus-within:border-primary">
          <input
            aria-label="كم صرفت فعلًا؟"
            inputMode="numeric"
            value={value}
            onChange={(e) => setSpent(digitsOnly(e.target.value).slice(0, 6))}
            className="h-full min-w-0 flex-1 bg-transparent text-lg font-bold outline-hidden"
          />
          <span className="text-sm text-muted-foreground">ر.س</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          حطّينا تقديرنا للرحلة، عدّله إذا صرفت غير كذا.
        </p>
      </Card>

      <div className="mt-auto pt-6">
        <Btn
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (await run(() => finishTrip(trip, parseNum(value)))) {
              app.resetDraft();
              navigate({ to: "/home" });
            }
            setBusy(false);
          }}
        >
          احفظ وارجع للرئيسية
        </Btn>
      </div>
    </main>
  );
}
