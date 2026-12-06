import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Heart, Map as MapIcon, Navigation, Pencil, RefreshCw, Star, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { TripMap } from "@/components/app/trip-map";
import { Btn, btnClass, Card, CatIcon, Chip, DemoBadge, EmptyState, Loading, Sheet } from "@/components/app/ui";
import {
  addFavorite,
  applyPlan,
  catalogQuery,
  currentTripQuery,
  dropGroups,
  favoritesQuery,
  planOf,
  removeFavorite,
  setTripTime,
  startTrip,
  useRun,
  type Trip,
  type TripStop,
} from "@/lib/db";
import { dur, durSpoken, minutesWord, num, sar, stopsWord, toAr } from "@/lib/format";
import { asCat, CATS, checkPlan, normalize, type Group, type LatLng, type Priority } from "@/lib/planner";
import { factWhy, fromStart, optimize, optionTag, stopFacts, tripMapsUrl, type PlanResult, type SavedPlan } from "@/lib/route-plan";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/plan")({
  head: () => seo("دبّرناها لك!", "خطة مشوارك: المحطات، التكلفة المتوقعة، والمدة كلها."),
  component: PlanScreen,
});

const originOf = (trip: Trip): LatLng | null =>
  trip.origin_lat !== null && trip.origin_lng !== null ? { lat: trip.origin_lat, lng: trip.origin_lng } : null;

const priorityOf = (trip: Trip): Priority => (trip.priority === "fast" || trip.priority === "cheap" ? trip.priority : "balanced");

const groupsOf = (plan: SavedPlan | null, stop: TripStop): Group[] => plan?.groups.filter((g) => stop.covers.includes(g.key)) ?? [];

function labelOf(plan: SavedPlan | null, trip: Trip, stop: TripStop) {
  const groups = groupsOf(plan, stop);
  const labels = groups.length > 0 ? groups.flatMap((g) => g.labels) : trip.trip_items.filter((i) => i.category === stop.category).map((i) => i.label);
  return labels.join("، ") || CATS[asCat(stop.category)].short;
}

/**
 * Re-orders the trip from what was already found and measured: no new Maps calls.
 * Stops keep their current place unless the change says otherwise.
 */
function replan(
  trip: Trip,
  plan: SavedPlan,
  favIds: string[],
  change: { groups?: Group[]; pick?: Record<string, string>; free?: boolean; priority?: Priority },
): PlanResult {
  const groups = change.groups ?? plan.groups;
  const fixed: Record<string, string> = {};
  if (!change.free) {
    for (const s of trip.trip_stops) for (const key of s.covers) if (s.place_id) fixed[key] = s.place_id;
    Object.assign(fixed, change.pick);
  }
  const result = optimize({ groups, options: plan.options, matrix: plan.matrix, priority: change.priority ?? priorityOf(trip), favIds, fixed });
  const facts = stopFacts(result, { ...plan, groups }, favIds);
  result.stops.forEach((s, i) => {
    const same = trip.trip_stops.find((o) => o.place_id === s.place_id && o.covers.join() === s.covers.join());
    const fact = facts[i];
    s.why = same?.why ?? (fact ? factWhy(fact) : "");
  });
  return result;
}

/** A friendly heads-up. It never blocks the trip. */
function Note({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div role="status" className="mt-3 rounded-[18px] bg-demo p-3 text-sm leading-relaxed text-demo-foreground">
      <p className="font-medium">{children}</p>
      {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

function NoteAction({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-full bg-card px-4 text-sm font-bold text-foreground">
      {children}
    </button>
  );
}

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
  const [suggesting, setSuggesting] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 1500);
    return () => clearTimeout(timer);
  }, [flash]);

  if (isPending) return <Loading />;
  const plan = trip ? planOf(trip) : null;
  const stops = trip?.trip_stops ?? [];
  const missing = plan?.groups.filter((g) => !stops.some((s) => s.covers.includes(g.key))) ?? [];
  if (!trip || (stops.length === 0 && missing.length === 0)) {
    return <EmptyState text="ما عندك خطة للحين. اكتب مشاويرك وندبّرها لك." to="/new" cta="دبّر مشوار جديد" />;
  }
  const favIds = favs.map((f) => f.place_id);
  const check = checkPlan(trip.est_cost_sar, trip.total_minutes, trip.budget_sar, trip.time_min);
  const origin = originOf(trip);
  const saved = [
    trip.saved_min > 0 ? minutesWord(trip.saved_min) : "",
    trip.saved_sar > 0 ? sar(trip.saved_sar) : "",
  ].filter(Boolean);

  const save = async (result: PlanResult, groups: Group[], patch: { priority?: Priority } = {}) => {
    if (!plan) return false;
    return run(() => applyPlan(trip.id, result, { ...plan, groups, legs: null }, patch));
  };
  const replanFresh = () => {
    if (!catalog) return;
    app.loadFromTrip(trip, catalog.products);
    navigate({ to: "/planning" });
  };
  const tryCheaper = async () => {
    if (!plan) return;
    const result = replan(trip, plan, favIds, { free: true, priority: "cheap" });
    if (result.cost >= trip.est_cost_sar) {
      toast("هذي أوفر خطة لقيناها من الأماكن القريبة");
      return;
    }
    if (await save(result, plan.groups, { priority: "cheap" })) toast("حدّثنا الخطة على الأوفر");
  };
  const forget = async (group: Group) => {
    if (!plan) return;
    const groups = plan.groups.filter((g) => g.key !== group.key);
    const ok = await run(async () => {
      await dropGroups(trip.id, [group], false);
      await applyPlan(trip.id, replan(trip, plan, favIds, { groups }), { ...plan, groups });
    });
    if (ok) toast("شلناها من الخطة");
  };

  return (
    <main className="flex min-h-dvh flex-col px-5">
      <header className="flex items-center gap-2 pt-6">
        <h1 className="text-[26px] font-bold leading-tight">دبّرناها لك!</h1>
        <DemoBadge>الأسعار تقريبية</DemoBadge>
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
        الأماكن والتقييمات من قوقل ماب. الأسعار ووقت الزيارة تقدير منّا، مو سعر المحل الفعلي.
      </p>

      {check.overBudget && (
        <Note
          actions={
            <>
              {priorityOf(trip) !== "cheap" && plan && <NoteAction onClick={tryCheaper}>جرّب الأوفر</NoteAction>}
              {stops.length > 1 && plan && (
                <NoteAction onClick={() => setEditing([...stops].sort((a, b) => b.est_cost_sar - a.est_cost_sar)[0] ?? null)}>احذف محطة</NoteAction>
              )}
            </>
          }
        >
          تنبيه: الخطة المتوقعة {sar(trip.est_cost_sar)}، يعني فوق ميزانيتك بـ {sar(-check.remainingBudget)}
        </Note>
      )}
      {check.overTime && (
        <Note actions={plan && <NoteAction onClick={() => setSuggesting(true)}>شوف اقتراحات</NoteAction>}>
          تنبيه: الرحلة المتوقعة {dur(trip.total_minutes)} وأنت حاط {durSpoken(trip.time_min)}
        </Note>
      )}
      {plan?.matrix.approx && <Note>ما قدرنا نجيب وقت الطريق الفعلي هالمرة، فالمسافات والدقائق هنا تقريبية.</Note>}
      {missing.map((g) => (
        <Note key={g.key} actions={<NoteAction onClick={() => forget(g)}>احذف المحطة</NoteAction>}>
          ما لقينا {g.labels.join("، ") || g.brand || CATS[g.cat].short}
        </Note>
      ))}

      <div className="mt-4 grid grid-cols-3 divide-x divide-x-reverse divide-card-border rounded-[24px] bg-card px-1 py-4 text-center shadow-float">
        <div>
          <div className="text-xl font-bold">{sar(trip.est_cost_sar)}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">التكلفة المتوقعة</div>
        </div>
        <div>
          <div className="text-xl font-bold">{dur(trip.total_minutes)}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">المدة كلها</div>
        </div>
        {check.openBudget ? (
          <div>
            <div className="text-xl font-bold">مفتوحة</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">ميزانيتك</div>
          </div>
        ) : check.overBudget ? (
          <div>
            <div className="text-[15px] font-bold leading-7 text-destructive">تجاوزت بـ {sar(-check.remainingBudget)}</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">فوق ميزانيتك</div>
          </div>
        ) : (
          <div>
            <div className="text-xl font-bold">{sar(check.remainingBudget)}</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">الباقي من ميزانيتك</div>
          </div>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        {stopsWord(stops.length)} · {num(trip.distance_km)} كم مع الرجعة
        {check.remainingMin > 0 ? ` · يبقى لك ${minutesWord(check.remainingMin)}` : ""}
      </p>
      {saved.length > 0 && (
        <p className="mt-1 text-center text-xs font-bold">وفّرت عليك {saved.join(" و")} عن ترتيبها بالدور وأقرب فرع</p>
      )}

      <ol className="mt-4 space-y-3">
        {stops.map((stop, i) => {
          const fav = favs.find((f) => f.place_id === stop.place_id);
          return (
            <li key={stop.id}>
              <Card className={cn("flex gap-3", flash === stop.place_id && "flash-lime")}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime text-base font-bold">{toAr(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CatIcon cat={asCat(stop.category)} className="size-3.5" />
                    <span className="truncate">{labelOf(plan, trip, stop)}</span>
                  </div>
                  <h2 className="text-[19px] font-bold leading-snug">{stop.name}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {sar(stop.est_cost_sar)}
                    {stop.is_approx ? " تقريبًا" : ""}
                    {stop.rating != null && (
                      <>
                        {" · "}
                        <Star className="inline size-3 -translate-y-px" fill="currentColor" aria-label="التقييم" /> {num(stop.rating)}
                      </>
                    )}
                    {" · "}
                    {minutesWord(stop.visit_min)} زيارة · {minutesWord(stop.drive_min)} طريق
                  </p>
                  {stop.why && <p className="mt-2 text-sm leading-relaxed">{stop.why}</p>}
                  {stop.note && <p className="mt-2 rounded-[12px] bg-demo px-2.5 py-1.5 text-xs font-medium leading-relaxed text-demo-foreground">{stop.note}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Chip aria-label={`عدّل محطة ${stop.name}`} disabled={!plan} onClick={() => setEditing(stop)}>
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

      <Chip className="mt-4 self-start" disabled={!catalog} onClick={() => replanFresh()}>
        <RefreshCw className="size-4" aria-hidden /> خلّنا نرتّبها من جديد
      </Chip>

      {stops.length > 0 && <TripMap trip={trip} className="mt-4 h-[300px] shrink-0 rounded-[24px]" />}

      <div className="sticky bottom-0 z-10 -mx-5 mt-auto space-y-3 bg-linear-to-t from-background from-80% to-transparent px-5 pb-5 pt-6">
        {stops.length > 0 && (
          <>
            <Btn
              onClick={async () => {
                if (await run(() => startTrip(trip.id))) navigate({ to: "/drive" });
              }}
            >
              <Navigation className="size-5" aria-hidden /> يلا ننطلق
            </Btn>
            {origin && (
              <a href={tripMapsUrl(origin, stops)} target="_blank" rel="noreferrer" className={btnClass("secondary", "font-medium")}>
                <MapIcon className="size-5" aria-hidden /> افتح الرحلة في قوقل ماب
              </a>
            )}
          </>
        )}
      </div>

      {editing && plan && (
        <EditSheet
          trip={trip}
          plan={plan}
          stop={editing}
          favIds={favIds}
          onClose={() => setEditing(null)}
          onDone={(placeId) => {
            setEditing(null);
            if (placeId) setFlash(placeId);
            toast("حدّثنا الخطة");
          }}
        />
      )}
      {suggesting && plan && <TimeSheet trip={trip} plan={plan} favIds={favIds} onClose={() => setSuggesting(false)} />}
    </main>
  );
}

function EditSheet({
  trip,
  plan,
  stop,
  favIds,
  onClose,
  onDone,
}: {
  trip: Trip;
  plan: SavedPlan;
  stop: TripStop;
  favIds: string[];
  onClose: () => void;
  onDone: (flashPlaceId?: string) => void;
}) {
  const run = useRun();
  const [picked, setPicked] = useState(stop.place_id);
  const [custom, setCustom] = useState("");

  const groups = groupsOf(plan, stop);
  const main = groups[0];
  const isFav = (id: string) => favIds.includes(id);
  // Up to five real alternatives from what the search found: hearted places first, then the nearest.
  const found = main ? (plan.options[main.key] ?? []) : [];
  const options = [...found].sort((a, b) => Number(isFav(b.id)) - Number(isFav(a.id)) || a.km - b.km).slice(0, 5);
  const current = found.find((o) => o.id === stop.place_id);
  if (current && !options.includes(current)) options[options.length - 1] = current;

  const confirm = async () => {
    const name = normalize(custom);
    const chosen = name ? found.find((o) => normalize(o.name).includes(name)) : found.find((o) => o.id === picked);
    if (name && !chosen) {
      toast("ما لقيناه ضمن الأماكن القريبة. اكتب اسمه في طلبك ورتّبها من جديد");
      return;
    }
    if (!chosen || chosen.id === stop.place_id) {
      onClose();
      return;
    }
    const pick: Record<string, string> = {};
    for (const g of groups) if (g === main || plan.options[g.key]?.some((o) => o.id === chosen.id)) pick[g.key] = chosen.id;
    const result = replan(trip, plan, favIds, { pick });
    if (await run(() => applyPlan(trip.id, result, { ...plan, legs: null }))) onDone(chosen.id);
  };

  const remove = async () => {
    const left = plan.groups.filter((g) => !groups.includes(g));
    const ok = await run(async () => {
      await dropGroups(trip.id, groups, false);
      await applyPlan(trip.id, replan(trip, plan, favIds, { groups: left }), { ...plan, groups: left, legs: null });
    });
    if (ok) onDone();
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`بدّل محطة ${CATS[asCat(stop.category)].short}`}
      description="مفضلتك أول، وبعدها أماكن حقيقية لقيناها لك في قوقل ماب."
    >
      <div role="radiogroup" aria-label="المحلات المتاحة" className="space-y-2">
        {options.map((o) => {
          const on = !custom.trim() && picked === o.id;
          const drive = fromStart(plan.matrix, o.id);
          const tag = main ? optionTag(o, options, plan, main.key) : null;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setPicked(o.id);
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
                  {o.name}
                  {o.id === stop.place_id && " · الحالي"}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  {o.rating != null && (
                    <span>
                      <Star className="inline size-3 -translate-y-px" fill="currentColor" aria-label="التقييم" /> {num(o.rating)}
                    </span>
                  )}
                  <span>{num(drive?.km ?? Math.round(o.km * 10) / 10)} كم</span>
                  {drive && <span>{minutesWord(drive.min)} طريق</span>}
                  <span>{sar(o.cost)} تقريبًا</span>
                  {isFav(o.id) && <span className="rounded-full bg-lime-light px-2 py-0.5 font-bold text-foreground">♥ من مفضلتك</span>}
                  {tag && <span className="rounded-full bg-soft px-2 py-0.5 font-bold text-foreground">{tag}</span>}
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
          placeholder="أو اكتب اسم محل من القائمة"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-hidden placeholder:text-muted-foreground"
        />
      </div>
      <div className="mt-4 space-y-2">
        <Btn onClick={confirm}>اعتمدها وحدّث الخطة</Btn>
        <Btn variant="danger" className="font-medium" onClick={remove}>
          <Trash2 className="size-4" aria-hidden /> ما أبيها، احذف المحطة
        </Btn>
        <button type="button" className="h-11 w-full text-[15px] font-bold" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </Sheet>
  );
}

/** Optional ideas when the trip needs more time than the user has. Every figure comes from the measured plan. */
function TimeSheet({ trip, plan, favIds, onClose }: { trip: Trip; plan: SavedPlan; favIds: string[]; onClose: () => void }) {
  const run = useRun();
  const stops = trip.trip_stops;
  const over = trip.total_minutes - trip.time_min;

  const options: { id: string; label: string; apply: () => Promise<unknown> }[] = [];
  if (stops.length > 1) {
    for (const s of stops) {
      const gone = groupsOf(plan, s);
      const groups = plan.groups.filter((g) => !gone.includes(g));
      const result = replan(trip, plan, favIds, { groups });
      const gain = trip.total_minutes - result.totalMin;
      if (gain <= 0) continue;
      options.push({
        id: `postpone-${s.id}`,
        label: `أجّل ${s.name} · توفّر ${dur(gain)}`,
        apply: async () => {
          await dropGroups(trip.id, gone, true);
          await applyPlan(trip.id, result, { ...plan, groups, legs: null });
        },
      });
    }
  }
  if (trip.priority !== "fast") {
    const result = replan(trip, plan, favIds, { free: true, priority: "fast" });
    const gain = trip.total_minutes - result.totalMin;
    const diff = Math.round(result.cost - trip.est_cost_sar);
    if (gain > 0) {
      options.push({
        id: "faster",
        label: `جرّب الأسرع · توفّر ${dur(gain)}${diff ? ` والسعر ${diff > 0 ? "+" : "−"}${sar(Math.abs(diff))}` : ""}`,
        apply: () => applyPlan(trip.id, result, { ...plan, legs: null }, { priority: "fast" }),
      });
    }
  }
  const extra = Math.ceil(over / 15) * 15;
  options.push({ id: "more-time", label: `زِد وقتك ${minutesWord(extra)}`, apply: () => setTripTime(trip.id, trip.time_min + extra) });

  const [picked, setPicked] = useState(options[0]?.id ?? "more-time");
  const choice = options.find((o) => o.id === picked) ?? options[0];

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="وقتك ما يكفي كل المشاوير"
      description={`الخطة تحتاج ${dur(trip.total_minutes)} وعندك ${durSpoken(trip.time_min)}. هذي اقتراحات لو تبي، وتقدر تمشي بالخطة زي ما هي.`}
    >
      <div role="radiogroup" aria-label="وش تأجّل أو تشيل؟" className="space-y-2">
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
      <div className="mt-4 space-y-2">
        <Btn
          onClick={async () => {
            if (choice && (await run(choice.apply))) {
              toast("حدّثنا الخطة");
              onClose();
            }
          }}
        >
          حدّث الخطة
        </Btn>
        <button type="button" className="h-11 w-full text-[15px] font-bold" onClick={onClose}>
          خلّها زي ما هي
        </button>
      </div>
    </Sheet>
  );
}
