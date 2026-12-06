import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Btn, Card, EmptyState } from "@/components/app/ui";
import { digitsOnly, dur, parseNum, sar, stopsWord, toAr } from "@/lib/format";
import { checkPlan } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/done")({
  head: () => seo("خلّصت مشاويرك!", "ملخص رحلتك: الوقت، الباقي من ميزانيتك، وكم صرفت فعلًا."),
  component: Done,
});

function Done() {
  const app = useApp();
  const navigate = useNavigate();
  const cost = app.stops?.reduce((t, s) => t + s.price, 0) ?? 0;
  const [spent, setSpent] = useState(toAr(cost));

  if (!app.stops || app.stops.length === 0) {
    return <EmptyState text="ما فيه رحلة نحفظها." to="/home" cta="ارجع للرئيسية" />;
  }
  const check = checkPlan(app.stops, app.budget, app.available);
  const left = app.budget - parseNum(spent);

  return (
    <main className="flex min-h-dvh flex-col px-5 pb-5 pt-16 text-center">
      <span className="mx-auto grid size-[104px] place-items-center rounded-[30px] bg-lime-light">
        <img src="/logo-icon.png" alt="شعار دبّرها" width={256} height={256} className="size-[72px]" />
      </span>
      <h1 className="mt-6 text-[28px] font-bold">خلّصت مشاويرك!</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {stopsWord(app.stops.length)} في رحلة وحدة، والباقي من وقتك لك.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Card>
          <div className="text-xs text-muted-foreground">وقت الرحلة</div>
          <div className="mt-1 text-xl font-bold">{dur(check.minutes)}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted-foreground">الباقي من ميزانيتك</div>
          <div className={cn("mt-1 text-xl font-bold", left < 0 && "text-destructive")} dir="ltr">
            {left < 0 ? "−" : ""}
            <span dir="rtl">{sar(Math.abs(left))}</span>
          </div>
        </Card>
      </div>

      <Card className="mt-3 text-start">
        <h2 className="text-[17px] font-bold">كم صرفت فعلًا؟</h2>
        <div className="mt-3 flex h-[54px] items-center rounded-[18px] border-[1.5px] border-border bg-card px-4 focus-within:border-primary">
          <input
            aria-label="كم صرفت فعلًا؟"
            inputMode="numeric"
            value={spent}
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
          onClick={() => {
            app.finishTrip(parseNum(spent));
            navigate({ to: "/home" });
          }}
        >
          احفظ وارجع للرئيسية
        </Btn>
      </div>
    </main>
  );
}
