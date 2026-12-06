import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { catalogQuery, createTrip, favoritesQuery, profileQuery } from "@/lib/db";
import { toAr } from "@/lib/format";
import { groupItems, todayISO, type LatLng } from "@/lib/planner";
import {
  candidates,
  factWhy,
  matrixNodes,
  optimize,
  optionsPerGroup,
  roughMatrix,
  searchQuery,
  shareSellers,
  shortlistAll,
  stopFacts,
  type Matrix,
  type Option,
  type SavedPlan,
} from "@/lib/route-plan";
import { seo } from "@/lib/seo";
import { describePlan, driveTimes, findPlaces, geocodeText } from "@/lib/trip.functions";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/planning")({
  head: () => seo("ندبّرها لك", "نرتّب محطاتك ونتأكد من الوقت والميزانية."),
  component: Planning,
});

const STEPS = ["فهمنا مشاويرك", "لقينا أقرب الأماكن", "نرتّب المحطات", "نتأكد من الوقت والميزانية"];
// Search and route answers are kept for the whole session, so the same question is never asked twice.
const KEEP = { staleTime: Infinity, gcTime: Infinity };
const spot = (p: LatLng) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

function Planning() {
  const app = useApp();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const search = useServerFn(findPlaces);
  const measure = useServerFn(driveTimes);
  const describe = useServerFn(describePlan);
  const locate = useServerFn(geocodeText);
  const [done, setDone] = useState(1);
  const [saved, setSaved] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const { draft, items } = app;
    if (items.length === 0) {
      navigate({ to: "/new", replace: true });
      return;
    }
    (async () => {
      const [catalog, profile, favs] = await Promise.all([
        qc.ensureQueryData(catalogQuery),
        qc.ensureQueryData(profileQuery),
        qc.ensureQueryData(favoritesQuery),
      ]);
      // Where the trip starts: the device location, else the typed neighbourhood, else the saved home.
      let origin: LatLng | null = draft.originLat !== null && draft.originLng !== null ? { lat: draft.originLat, lng: draft.originLng } : null;
      if (!origin && draft.start.trim()) {
        const query = [draft.start.trim(), profile?.city].filter(Boolean).join("، ");
        origin = (await qc.fetchQuery({ queryKey: ["geocode", query], queryFn: () => locate({ data: { query } }), ...KEEP })).at;
      }
      if (!origin && profile?.home_lat != null && profile.home_lng != null) origin = { lat: profile.home_lat, lng: profile.home_lng };
      if (!origin) {
        toast("ما عرفنا وين بتبدأ. اكتب الحي بشكل أوضح أو حدّد موقعك");
        navigate({ to: "/new", replace: true });
        return;
      }
      const from = origin;
      const radiusKm = profile?.default_radius_km ?? 7;
      const groups = groupItems(items);

      // One search per group, by the item itself. It looks near the start first and goes wider on its own only when nothing is in reach.
      const searches = groups.map((g) => ({ key: g.key, query: searchQuery(g), anywhere: !!g.brand || !!g.placeHint }));
      const { found } = await qc.fetchQuery({
        queryKey: ["places", spot(from), radiusKm, searches.map((s) => s.query)],
        queryFn: () => search({ data: { origin: from, radiusKm, searches } }),
        ...KEEP,
      });
      setDone(2);

      const today = todayISO();
      const all: Record<string, Option[]> = {};
      for (const g of groups) {
        const hit = found[g.key];
        all[g.key] = hit ? candidates(g, hit.places, from, radiusKm, hit.reachKm, catalog, today) : [];
      }
      const options = shortlistAll(groups, shareSellers(groups, all, catalog, today), optionsPerGroup(groups.length));
      const nodes = matrixNodes(options);

      let matrix: Matrix = { ids: ["origin"], min: [[0]], km: [[0]], approx: false };
      if (nodes.length > 0) {
        const points = [from, ...nodes.map((n) => ({ lat: n.lat, lng: n.lng }))];
        const real = await qc.fetchQuery({
          queryKey: ["matrix", spot(from), nodes.map((n) => n.id)],
          queryFn: () => measure({ data: { points } }),
          ...KEEP,
        });
        matrix = real.matrix ? { ids: ["origin", ...nodes.map((n) => n.id)], ...real.matrix, approx: false } : roughMatrix(from, nodes);
      }
      const favIds = favs.map((f) => f.place_id);
      const result = optimize({ groups, options, matrix, priority: draft.priority, favIds });
      setDone(3);

      const plan: SavedPlan = { groups, options, matrix, legs: null, radiusKm };
      const facts = stopFacts(result, plan, favIds);
      if (result.stops.length > 0) {
        const stops = result.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
        const words = await qc
          .fetchQuery({
            queryKey: ["describe", spot(from), result.stops.map((s) => s.place_id), draft.priority],
            queryFn: () => describe({ data: { origin: from, stops, facts } }),
            ...KEEP,
          })
          .catch(() => ({ why: null, legs: null }));
        plan.legs = words.legs;
        result.stops.forEach((s, i) => {
          const fact = facts[i];
          s.why = toAr(words.why?.[i] ?? (fact ? factWhy(fact) : ""));
        });
      }

      await createTrip({
        rawText: draft.text,
        budget: app.budget,
        timeMin: app.available,
        priority: draft.priority,
        origin: from,
        originLabel: draft.start,
        items,
        result,
        plan,
      });
      await qc.invalidateQueries({ queryKey: ["trip"] });
      setDone(STEPS.length);
      setSaved(true);
    })().catch((error) => {
      console.error(error);
      toast("ما قدرنا ندبّرها هالمرة، جرّب مرة ثانية");
      navigate({ to: "/review", replace: true });
    });
    // Runs once per visit; the plan is built from the request as it is on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => navigate({ to: "/plan", replace: true }), 450);
    return () => clearTimeout(timer);
  }, [saved, navigate]);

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
