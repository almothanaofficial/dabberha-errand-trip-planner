import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/planning")({
  head: () => seo("ندبّرها لك", "نرتّب محطاتك ونتأكد من الوقت والميزانية."),
  component: Planning,
});

const STEPS = ["فهمنا مشاويرك", "لقينا أقرب الأماكن", "نرتّب المحطات", "نتأكد من الوقت والميزانية"];

function Planning() {
  const { makePlan, items } = useApp();
  const navigate = useNavigate();
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (items.length === 0) {
      navigate({ to: "/new", replace: true });
      return;
    }
    makePlan();
    const timer = setInterval(() => setDone((d) => d + 1), 650);
    return () => clearInterval(timer);
    // Runs once per visit; the plan is built from the items as they are on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (done < STEPS.length) return;
    const timer = setTimeout(() => navigate({ to: "/plan", replace: true }), 450);
    return () => clearTimeout(timer);
  }, [done, navigate]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-8" aria-busy="true">
      <div
        className="size-14 animate-spin rounded-full border-4 border-card-border border-t-primary motion-reduce:animate-none"
        aria-hidden
      />
      <h1 className="mt-6 text-[26px] font-bold">ندبّرها لك…</h1>
      <ol className="mt-6 space-y-3" aria-live="polite">
        {STEPS.map((step, i) => {
          const ticked = i < done;
          return (
            <li
              key={step}
              className={cn("flex items-center gap-3 text-base", ticked ? "font-medium" : "text-muted-foreground/70")}
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full border-[1.5px]",
                  ticked ? "border-primary bg-primary text-primary-foreground" : "border-border",
                )}
              >
                {ticked && <Check className="size-3.5" aria-label="تم" />}
              </span>
              {step}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
