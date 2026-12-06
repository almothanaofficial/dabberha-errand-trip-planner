import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { catalogQuery, createTrip, favoritesQuery, profileQuery } from "@/lib/db";
import { findNeighbourhood } from "@/lib/places";
import { buildPlan, DEMO_CENTER, todayISO } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/planning")({
  head: () => seo("ندبّرها لك", "نرتّب محطاتك ونتأكد من الوقت والميزانية."),
  component: Planning,
});

const STEPS = ["فهمنا مشاويرك", "لقينا أقرب الأماكن", "نرتّب المحطات", "نتأكد من الوقت والميزانية"];

function Planning() {
  const app = useApp();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [done, setDone] = useState(0);
  const [saved, setSaved] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => setDone((d) => d + 1), 650);
    if (!started.current) {
      started.current = true;
      const { draft, items } = app;
      if (items.length === 0) {
        navigate({ to: "/new", replace: true });
      } else {
        (async () => {
          const [catalog, profile, favs] = await Promise.all([
            qc.ensureQueryData(catalogQuery),
            qc.ensureQueryData(profileQuery),
            qc.ensureQueryData(favoritesQuery),
          ]);
          const home = profile?.home_lat != null && profile.home_lng != null ? { lat: profile.home_lat, lng: profile.home_lng } : null;
          const typed = draft.originLat !== null && draft.originLng !== null ? { lat: draft.originLat, lng: draft.originLng } : null;
          const origin = typed ?? findNeighbourhood(draft.start) ?? home ?? DEMO_CENTER;
          const stops = buildPlan({
            items,
            priority: draft.priority,
            origin,
            radiusKm: profile?.default_radius_km ?? 7,
            catalog,
            favPlaceIds: favs.map((f) => f.place_id),
            today: todayISO(),
          });
          await createTrip({
            rawText: draft.text,
            budget: app.budget,
            timeMin: app.available,
            priority: draft.priority,
            origin,
            originLabel: draft.start,
            items,
            stops,
          });
          await qc.invalidateQueries({ queryKey: ["trip"] });
          setSaved(true);
        })().catch((error) => {
          console.error(error);
          toast.error("ما قدرنا ندبّرها، جرّب مرة ثانية");
          navigate({ to: "/review", replace: true });
        });
      }
    }
    return () => clearInterval(timer);
    // Runs once per visit; the plan is built from the request as it is on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (done < STEPS.length || !saved) return;
    const timer = setTimeout(() => navigate({ to: "/plan", replace: true }), 450);
    return () => clearTimeout(timer);
  }, [done, saved, navigate]);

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
