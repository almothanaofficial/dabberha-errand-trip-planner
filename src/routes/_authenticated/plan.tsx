import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, Heart, Map as MapIcon, Navigation, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { MapArt, routePoints } from "@/components/app/map-art";
import { Btn, btnClass, Card, CatIcon, Chip, DemoBadge, EmptyState, Loading, Sheet } from "@/components/app/ui";
import {
  addFavorite,
  catalogQuery,
  currentTripQuery,
  favoritesQuery,
  postponeStop,
  profileQuery,
  removeFavorite,
  removeStop,
  replaceStop,
  setTripTime,
  startTrip,
  useRun,
  type Trip,
  type TripStop,
} from "@/lib/db";
import { dur, durLong, minutesWord, num, sar, stopsWord, toAr } from "@/lib/format";
import {
  asCat,
  candidates,
  CATS,
  checkPlan,
  DEMO_CENTER,
  matchProducts,
  normalize,
  quote,
  todayISO,
  toStop,
  whyLine,
  type Catalog,
  type LatLng,
  type Priority,
  type Quote,
} from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/plan")({
  head: () => seo("دبّرناها لك!", "خطة مشوارك: المحطات، التكلفة المتوقعة، والمدة كلها."),
  component: PlanScreen,
});

const mapsUrl = (stops: TripStop[]) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stops.map((s) => `${s.lat},${s.lng}`).join(" "))}`;

const originOf = (trip: Trip): LatLng =>
  trip.origin_lat !== null && trip.origin_lng !== null ? { lat: trip.origin_lat, lng: trip.origin_lng } : DEMO_CENTER;

const labelOf = (trip: Trip, stop: TripStop) =>
  trip.trip_items
    .filter((i) => i.category === stop.category)
    .map((i) => i.label)
    .join(stop.category === "supermarket" ? " و" : "، ") || CATS[asCat(stop.category)].short;

/** Quotes for every store that could replace this stop, priced for this trip's items. */
function quotesFor(trip: Trip, stop: TripStop, catalog: Catalog, radiusKm: number, everywhere = false): Quote[] {
  const cat = asCat(stop.category);
  const index = trip.trip_stops.findIndex((s) => s.id === stop.id);
  const prev = trip.trip_stops[index - 1];
  const from = prev && prev.lat !== null && prev.lng !== null ? { lat: prev.lat, lng: prev.lng } : originOf(trip);
  const items = trip.trip_items
    .filter((i) => i.category === stop.category)
    .map((i) => ({ productId: (catalog.products.find((p) => p.name_ar === i.label) ?? matchProducts(i.label, catalog.products)[0])?.id ?? null }));
  const stores = everywhere ? catalog.stores.filter((s) => s.category === cat) : candidates(cat, originOf(trip), radiusKm, catalog);
  return stores.map((s) => quote(s, items, from, catalog, todayISO()));
}

const priorityOf = (trip: Trip): Priority => (trip.priority === "fast" || trip.priority === "cheap" ? trip.priority : "balanced");

function Radio({ on }: { on: boolean }) {
  return (
    <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", on ? "border-primary" : "border-disabled")}>
      {on && <span className="size-3 rounded-full bg-primary" />}
    </span>
  );
}

function PlanScreen() {
  const app = useApp();
  const navigate = useNavigate();
  const run = useRun();
  const { data: trip, isPending } = useQuery(currentTripQuery);
  const { data: favs = [] } = useQuery(favoritesQuery);
  const { data: catalog } = useQuery(catalogQuery);
  const [editing, setEditing] = useState<TripStop | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 1500);
    return () => clearTimeout(timer);
  }, [flash]);

  if (isPending) return <Loading />;
  if (!trip || trip.trip_stops.length === 0) {
    return <EmptyState text="ما عندك خطة للحين. اكتب مشاويرك وندبّرها لك." to="/new" cta="دبّر مشوار جديد" />;
  }
  const stops = trip.trip_stops;
  const check = checkPlan(stops, trip.budget_sar, trip.time_min);
  if (check.overTime && trip.status === "planned") return <ShortTime trip={trip} />;

  return (
    <main className="flex min-h-dvh flex-col px-5">
      <header className="flex items-center gap-2 pt-6">
        <h1 className="text-[26px] font-bold leading-tight">دبّرناها لك!</h1>
        <DemoBadge />
        <span className="flex-1" />
        <Link
          to="/home"
          aria-label="ارجع"
          className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-card-border bg-card"
        >
          <ArrowLeft className="size-5" />
        </Link>
      </header>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        الأماكن والأسعار هنا تجريبية للعرض بس، مو معلومات حقيقية.
      </p>

      {check.overBudget && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-[18px] border-[1.5px] border-destructive/40 bg-destructive/10 p-3 text-sm font-bold text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          الخطة تعدّت ميزانيتك. جرّب الأوفر أو احذف محطة
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 divide-x divide-x-reverse divide-card-border rounded-[24px] bg-card px-1 py-4 text-center shadow-float">
        <div>
          <div className="text-xl font-bold">{sar(check.cost)}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">التكلفة المتوقعة</div>
        </div>
        <div>
          <div className="text-xl font-bold">{dur(check.minutes)}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">المدة كلها</div>
        </div>
        <div>
          <div className={cn("text-xl font-bold", check.overBudget && "text-destructive")} dir="ltr">
            {check.remainingBudget < 0 ? "−" : ""}
            <span dir="rtl">{sar(Math.abs(check.remainingBudget))}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">الباقي من ميزانيتك</div>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        {stopsWord(stops.length)} · {num(trip.distance_km)} كم · يبقى لك {minutesWord(Math.max(0, check.remainingMin))}
      </p>

      <ol className="mt-4 space-y-3">
        {stops.map((stop, i) => {
          const fav = favs.find((f) => f.place_id === stop.place_id);
          return (
            <li key={stop.id}>
              <Card className={cn("flex gap-3", flash === stop.id && "flash-lime")}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime text-base font-bold">{toAr(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CatIcon cat={asCat(stop.category)} className="size-3.5" />
                    <span className="truncate">{labelOf(trip, stop)}</span>
                  </div>
                  <h2 className="text-[19px] font-bold leading-snug">{stop.name}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {sar(stop.est_cost_sar)}
                    {stop.is_approx ? " تقريبًا" : ""} · محدّث اليوم · {minutesWord(stop.visit_min)} زيارة · {minutesWord(stop.drive_min)} طريق
                  </p>
                  <p className="mt-2 text-sm leading-relaxed">{stop.why}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Chip aria-label={`عدّل محطة ${stop.name}`} onClick={() => setEditing(stop)}>
                    <Pencil className="size-3.5" aria-hidden /> عدّل
                  </Chip>
                  {stop.place_id && (
                    <button
                      type="button"
                      aria-pressed={!!fav}
                      aria-label={fav ? `شيل ${stop.name} من مفضلتك` : `احفظ ${stop.name} في مفضلتك`}
                      onClick={async () => {
                        const placeId = stop.place_id;
                        if (!placeId) return;
                        const ok = await run(() => (fav ? removeFavorite(fav.id) : addFavorite(placeId, stop.name, stop.category)));
                        if (ok) toast(fav ? "شلنا المحل من مفضلتك" : "حفظنا المحل في مفضلتك");
                      }}
                      className={cn(
                        "grid size-11 place-items-center rounded-full border-[1.5px]",
                        fav ? "border-primary bg-primary text-lime" : "border-card-border bg-card",
                      )}
                    >
                      <Heart className="size-5" fill={fav ? "currentColor" : "none"} />
                    </button>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      <Chip
        className="mt-4 self-start"
        disabled={!catalog}
        onClick={() => {
          if (!catalog) return;
          app.loadFromTrip(trip, catalog.products);
          navigate({ to: "/planning" });
        }}
      >
        <RefreshCw className="size-4" aria-hidden /> خلّنا نرتّبها من جديد
      </Chip>

      <MapArt h={270} points={routePoints(stops.map((s) => asCat(s.category)), "wide")} className="mt-4 rounded-[24px]" />

      <div className="sticky bottom-0 z-10 -mx-5 mt-4 space-y-3 bg-linear-to-t from-background from-80% to-transparent px-5 pb-5 pt-6">
        <Btn
          onClick={async () => {
            if (await run(() => startTrip(trip.id))) navigate({ to: "/drive" });
          }}
        >
          <Navigation className="size-5" aria-hidden /> يلا ننطلق
        </Btn>
        <a href={mapsUrl(stops)} target="_blank" rel="noreferrer" className={btnClass("secondary", "font-medium")}>
          <MapIcon className="size-5" aria-hidden /> افتح الرحلة في قوقل ماب
        </a>
      </div>

      {editing && catalog && (
        <EditSheet
          trip={trip}
          stop={editing}
          catalog={catalog}
          onClose={() => setEditing(null)}
          onDone={(id) => {
            setEditing(null);
            if (id) setFlash(id);
            toast("حدّثنا الخطة");
          }}
        />
      )}
    </main>
  );
}

function EditSheet({
  trip,
  stop,
  catalog,
  onClose,
  onDone,
}: {
  trip: Trip;
  stop: TripStop;
  catalog: Catalog;
  onClose: () => void;
  onDone: (flashId?: string) => void;
}) {
  const run = useRun();
  const { data: favs = [] } = useQuery(favoritesQuery);
  const radius = useQuery(profileQuery).data?.default_radius_km ?? 7;
  const [picked, setPicked] = useState(stop.place_id);
  const [custom, setCustom] = useState("");

  const favIds = favs.map((f) => f.place_id);
  const isFav = (q: Quote) => !!q.store.place_id && favIds.includes(q.store.place_id);
  const quotes = quotesFor(trip, stop, catalog, radius);
  const options = [...quotes].sort((a, b) => Number(isFav(b)) - Number(isFav(a)));

  const confirm = async () => {
    const name = normalize(custom);
    let chosen: Quote | undefined;
    let pool = quotes;
    if (name) {
      // Typed store name: the nearest branch of it, wherever it is.
      pool = quotesFor(trip, stop, catalog, radius, true);
      chosen = pool
        .filter((q) => normalize(q.store.name).includes(name) || (q.store.chain && normalize(q.store.chain).includes(name)))
        .sort((a, b) => a.km - b.km)[0];
      if (!chosen) {
        toast.error("ما لقينا محل بهالاسم قريب منك");
        return;
      }
    } else {
      chosen = options.find((o) => o.store.place_id === picked);
    }
    if (!chosen || chosen.store.place_id === stop.place_id) {
      onClose();
      return;
    }
    const next = toStop(chosen, whyLine(chosen, pool, priorityOf(trip), isFav(chosen)));
    if (await run(() => replaceStop(trip.id, stop.id, next))) onDone(stop.id);
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`بدّل محطة ${CATS[asCat(stop.category)].short}`}
      description="مفضلتك أول، وبعدها أماكن قريبة على طريقك."
    >
      <div role="radiogroup" aria-label="المحلات المتاحة" className="space-y-2">
        {options.map((o) => {
          const on = !custom.trim() && picked === o.store.place_id;
          return (
            <button
              key={o.store.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setPicked(o.store.place_id);
                setCustom("");
              }}
              className={cn(
                "flex min-h-[64px] w-full items-center gap-3 rounded-[20px] border-2 bg-card px-4 py-2 text-start",
                on ? "border-primary" : "border-card-border",
              )}
            >
              <Radio on={on} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">
                  {o.store.name}
                  {o.store.place_id === stop.place_id && " · الحالي"}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {sar(o.total)}
                  {o.approx ? " تقريبًا" : ""} · {minutesWord(o.visit + o.drive)}
                  {isFav(o) && (
                    <span className="rounded-full bg-lime-light px-2 py-0.5 font-bold text-foreground">♥ من مفضلتك</span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex h-[54px] items-center gap-2 rounded-[18px] border-[1.5px] border-border bg-card px-4 focus-within:border-primary">
        <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          aria-label="اكتب اسم محل تبيه"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="أو اكتب اسم محل تبيه، مثلًا: بنده"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-hidden placeholder:text-muted-foreground"
        />
      </div>
      {custom.trim() && <p className="mt-1.5 text-xs text-muted-foreground">بنلقى لك أقرب فرع من «{custom.trim()}» على طريقك.</p>}
      <div className="mt-4 space-y-2">
        <Btn onClick={confirm}>اعتمدها وحدّث الخطة</Btn>
        <Btn
          variant="danger"
          className="font-medium"
          onClick={async () => {
            if (await run(() => removeStop(trip.id, stop.id))) onDone();
          }}
        >
          <Trash2 className="size-4" aria-hidden /> ما أبيها، احذف المحطة
        </Btn>
        <button type="button" className="h-11 w-full text-[15px] font-bold" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </Sheet>
  );
}

/** 08ب: the plan needs more time than the user has. */
function ShortTime({ trip }: { trip: Trip }) {
  const run = useRun();
  const { data: catalog } = useQuery(catalogQuery);
  const radius = useQuery(profileQuery).data?.default_radius_km ?? 7;
  const stops = trip.trip_stops;
  const check = checkPlan(stops, trip.budget_sar, trip.time_min);
  const over = -check.remainingMin;

  const options: { id: string; label: string; apply: () => Promise<unknown> }[] = [];
  if (stops.length > 1) {
    for (const s of stops.filter((x) => x.category !== "supermarket")) {
      options.push({
        id: `postpone-${s.id}`,
        label: `أجّل ${CATS[asCat(s.category)].the} · توفّر ${dur(s.visit_min + s.drive_min)}`,
        apply: () => postponeStop(trip.id, s, labelOf(trip, s)),
      });
    }
  }
  const market = stops.find((s) => s.category === "supermarket");
  if (market && catalog) {
    const quotes = quotesFor(trip, market, catalog, radius);
    const closer = [...quotes].sort((a, b) => a.visit + a.drive - (b.visit + b.drive))[0];
    const saved = closer ? market.visit_min + market.drive_min - closer.visit - closer.drive : 0;
    if (closer && closer.store.place_id !== market.place_id && saved > 0) {
      const diff = Math.round((closer.total - market.est_cost_sar) * 100) / 100;
      options.push({
        id: "closer",
        label: `اختار سوبرماركت أقرب · توفّر ${dur(saved)} والسعر ${diff >= 0 ? "+" : "−"}${sar(Math.abs(diff))}`,
        apply: () => replaceStop(trip.id, market.id, toStop(closer, whyLine(closer, quotes, "fast", false))),
      });
    }
  }
  const extra = Math.ceil(over / 15) * 15;
  options.push({
    id: "more-time",
    label: `زِد وقتك ${minutesWord(extra)}`,
    apply: () => setTripTime(trip.id, trip.time_min + extra),
  });

  const [picked, setPicked] = useState(options[0]?.id ?? "more-time");
  const choice = options.find((o) => o.id === picked) ?? options[0];

  return (
    <main className="flex min-h-dvh flex-col px-5 pb-5">
      <header className="flex items-center gap-2 pt-6">
        <h1 className="flex-1 text-[26px] font-bold leading-tight">الوقت ما يكفي</h1>
        <Link
          to="/home"
          aria-label="ارجع"
          className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-card-border bg-card"
        >
          <ArrowLeft className="size-5" />
        </Link>
      </header>
      <section className="mt-4 rounded-[24px] bg-lime-light p-5">
        <h2 className="text-xl font-bold">وقتك ما يكفي كل المشاوير</h2>
        <p className="mt-1 text-sm leading-relaxed">
          الخطة تحتاج {dur(check.minutes)} وعندك {durLong(trip.time_min)}
        </p>
      </section>
      <h2 className="mt-6 text-[17px] font-bold">وش تأجّل أو تشيل؟</h2>
      <div role="radiogroup" aria-label="وش تأجّل أو تشيل؟" className="mt-3 space-y-2">
        {options.map((o) => {
          const on = choice?.id === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPicked(o.id)}
              className={cn(
                "flex min-h-[60px] w-full items-center gap-3 rounded-[20px] border-2 bg-card px-4 py-2 text-start font-medium",
                on ? "border-primary" : "border-card-border",
              )}
            >
              <Radio on={on} />
              {o.label}
            </button>
          );
        })}
      </div>
      <div className="mt-auto pt-6">
        <Btn
          onClick={async () => {
            if (choice && (await run(choice.apply))) toast("حدّثنا الخطة");
          }}
        >
          حدّث الخطة
        </Btn>
      </div>
    </main>
  );
}

