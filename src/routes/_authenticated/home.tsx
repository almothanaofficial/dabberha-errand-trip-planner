import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Hourglass, Lightbulb, MapPin, MapPinned, Plus, RefreshCw, Send, Sparkles, Star } from "lucide-react";
import { toast } from "sonner";

import { AroundMap } from "@/components/app/around-map";
import { btnClass, Card, CatIcon, Chip, DemoBadge, EmptyCard, IconBtn } from "@/components/app/ui";
import { addPostponed, catalogQuery, doneTripsQuery, postponedQuery, profileQuery, removePostponed, useRun } from "@/lib/db";
import { dayLabel, dur, num, sar, stopsWord, updatedLabel } from "@/lib/format";
import { pickNearby, requestFor, tipFor } from "@/lib/nearby";
import { asCat, CATS, nearbyOffers, todayISO } from "@/lib/planner";
import type { NearPlace } from "@/lib/route-plan";
import { seo } from "@/lib/seo";
import { aroundHome } from "@/lib/trip.functions";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => seo("الرئيسية", "اكتب مشوارك اليوم، وشوف اللي حولك وآخر رحلاتك."),
  component: HomeScreen,
});

const EXAMPLES = ["قهوة ودونات", "مقاضي البيت", "هدية وعطر", "صيدلية وقهوة"];

/** Today's nearby places, kept on the device so the search runs once a day per home. */
function readDay(key: string, day: string): NearPlace[] | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { day?: string; places?: NearPlace[] } | null;
    return saved?.day === day && Array.isArray(saved.places) ? saved.places : null;
  } catch {
    return null;
  }
}

function HomeScreen() {
  const app = useApp();
  const navigate = useNavigate();
  const run = useRun();
  const { data: profile } = useQuery(profileQuery);
  const { data: catalog } = useQuery(catalogQuery);
  const { data: postponed = [] } = useQuery(postponedQuery);
  const done = useQuery(doneTripsQuery).data;
  const last = done?.[0];
  const around = useServerFn(aroundHome);
  const reminder = postponed[0];

  const home = profile?.home_lat != null && profile.home_lng != null ? { lat: profile.home_lat, lng: profile.home_lng } : null;
  // Offers show only for stores inside the user's radius; with none, the card is hidden.
  const offers = catalog && home ? nearbyOffers(catalog, home, profile?.default_radius_km ?? 7, todayISO()) : [];
  const updated = catalog?.prices.reduce((max, p) => (p.updated_at > max ? p.updated_at : max), "");

  const today = todayISO();
  const spot = home ? `${home.lat.toFixed(3)},${home.lng.toFixed(3)}` : "";
  const nearby = useQuery({
    queryKey: ["nearby", spot, today],
    enabled: !!home,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async (): Promise<NearPlace[]> => {
      const key = `dabberha:nearby:${spot}`;
      const kept = readDay(key, today);
      if (kept) return kept;
      const { places } = await around({ data: { origin: home ?? { lat: 0, lng: 0 }, radiusKm: Math.min(profile?.default_radius_km ?? 7, 5) } });
      if (!places) throw new Error("nearby places unavailable");
      try {
        localStorage.setItem(key, JSON.stringify({ day: today, places }));
      } catch {
        // Private mode: the answer is still kept for this session.
      }
      return places;
    },
  });
  const now = new Date();
  const open = nearby.data ? pickNearby(nearby.data, now, 6) : [];
  const addPlace = (p: NearPlace) => {
    app.addToDraft(requestFor(p));
    toast("أضفناه لطلبك، كمّله من فوق");
  };

  const thisMonth = (done ?? []).filter((t) => {
    const d = new Date(t.created_at);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const monthStops = thisMonth.reduce((t, x) => t + x.trip_stops.length, 0);
  const monthMin = thisMonth.reduce((t, x) => t + x.saved_min, 0);
  const monthSar = thisMonth.reduce((t, x) => t + x.saved_sar, 0);

  const repeat = () => {
    if (!last || !catalog) return;
    app.loadFromTrip(last, catalog.products);
    navigate({ to: "/review" });
  };

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <h1 className="text-[26px] font-bold">هلا {profile?.name}</h1>

      <Link
        to="/new"
        className="flex h-[62px] items-center gap-3 rounded-[20px] border-2 border-primary bg-card pe-2 ps-4"
      >
        <Sparkles className="size-5 shrink-0" aria-hidden />
        <span className={app.draft.text.trim() ? "min-w-0 flex-1 truncate text-base font-medium" : "min-w-0 flex-1 truncate text-base text-muted-foreground"}>
          {app.draft.text.trim() || "وش مشوارك اليوم؟"}
        </span>
        <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-primary text-lime">
          <Send className="size-5 -scale-x-100" aria-hidden />
        </span>
      </Link>

      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" aria-label="أمثلة سريعة">
        {EXAMPLES.map((text) => (
          <Chip
            key={text}
            className="border-card-border"
            onClick={() => {
              app.patchDraft({ text });
              navigate({ to: "/new" });
            }}
          >
            {text}
          </Chip>
        ))}
      </div>

      <Card>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-[17px] font-bold">حولك</h2>
          {profile?.home_label && <span className="truncate text-xs text-muted-foreground">البيت · {profile.home_label}</span>}
        </div>
        {home ? (
          <AroundMap home={home} places={open} onAdd={addPlace} />
        ) : (
          <EmptyCard Icon={MapPinned} title="حدّد موقع بيتك" text="عشان نوريك الكوفيات والسوبرماركت والصيدليات اللي حولك.">
            <Link to="/account" className={btnClass("primary", "h-11 w-auto px-6 text-[15px]")}>
              حدّد الموقع
            </Link>
          </EmptyCard>
        )}
      </Card>

      {reminder ? (
        <section className="rounded-[24px] bg-lime-light p-4" aria-label="تذكير">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-card">
              <Hourglass className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-muted-foreground">تذكير</div>
              <h2 className="text-[17px] font-bold leading-snug">
                {reminder.from_trip_id
                  ? `أجّلت ${CATS[asCat(reminder.category)].the} من رحلة ${dayLabel(reminder.created_at)}`
                  : `${reminder.label} ينتظرك من عروض هالأسبوع`}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {reminder.from_trip_id ? "ما كفّى الوقت، تبي تضيفه لمشوار اليوم؟" : "تبي تضيفه لمشوار اليوم؟"}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground"
              onClick={async () => {
                app.addToDraft(reminder.label);
                if (await run(() => removePostponed(reminder.id))) toast("أضفناه لمشوارك الجاي");
              }}
            >
              أضفه لمشوارك
            </button>
            <button type="button" className="h-11 px-4 text-sm font-bold" onClick={() => run(() => removePostponed(reminder.id))}>
              شيله
            </button>
          </div>
        </section>
      ) : (
        <section className="flex items-start gap-3 rounded-[24px] bg-lime-light p-4" aria-label="نصيحة اليوم">
          <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-card">
            <Lightbulb className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-muted-foreground">نصيحة اليوم</div>
            <h2 className="text-[17px] font-bold leading-snug">{tipFor(now.getHours())}</h2>
          </div>
        </section>
      )}

      {last ? (
        <Card className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-lime-light">
            <RefreshCw className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground">آخر رحلة · {dayLabel(last.created_at)}</div>
            <div className="truncate text-[17px] font-bold">
              {[...new Set(last.trip_stops.map((s) => CATS[asCat(s.category)].short))].join("، ")}
            </div>
            <div className="text-xs text-muted-foreground">
              {stopsWord(last.trip_stops.length)} · {sar(last.actual_cost_sar ?? last.est_cost_sar)} · {dur(last.total_minutes)}
            </div>
          </div>
          <Chip onClick={repeat}>كرّرها</Chip>
        </Card>
      ) : (
        <Card>
          <EmptyCard Icon={Sparkles} title="أول مشوار لك؟" text="اكتب مشاويرك وخلّها علينا">
            <Link to="/new" className={btnClass("primary", "h-11 w-auto px-6 text-[15px]")}>
              دبّر أول مشوار
            </Link>
          </EmptyCard>
        </Card>
      )}

      {home && (
        <Card>
          <h2 className="text-[17px] font-bold">قريب منك ومفتوح الحين</h2>
          <p className="text-xs text-muted-foreground">من قوقل ماب · حسب أوقات الدوام المعلنة</p>
          {open.length > 0 ? (
            <>
              <ul className="mt-2 divide-y divide-card-border">
                {open.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-soft">
                      <CatIcon cat={p.cat} className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {CATS[p.cat].short}
                        {p.rating != null && (
                          <>
                            {" · "}
                            <Star className="inline size-3 -translate-y-px" fill="currentColor" aria-label="التقييم" /> {num(p.rating)}
                          </>
                        )}
                        {" · "}
                        {num(p.km)} كم
                      </div>
                    </div>
                    <IconBtn label={`أضف ${p.name} لمشوارك`} onClick={() => addPlace(p)}>
                      <Plus className="size-5" />
                    </IconBtn>
                  </li>
                ))}
              </ul>
              <p className="pt-1 text-xs text-muted-foreground">اضغط + ونضيفه لطلبك الجديد.</p>
            </>
          ) : nearby.isPending ? (
            <ul className="mt-3 space-y-3" aria-label="نحمّل الأماكن القريبة">
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-11 animate-pulse rounded-[12px] bg-soft motion-reduce:animate-none" />
              ))}
            </ul>
          ) : (
            <EmptyCard
              Icon={MapPin}
              title={nearby.isError ? "ما قدرنا نجيب الأماكن اللي حولك" : "ما فيه شي قريب مفتوح الحين"}
              text={nearby.isError ? "جرّب مرة ثانية بعد شوي." : "اكتب مشوارك وندوّر لك أبعد شوي."}
            >
              {nearby.isError ? (
                <Chip onClick={() => nearby.refetch()}>
                  <RefreshCw className="size-4" aria-hidden /> جرّب مرة ثانية
                </Chip>
              ) : (
                <Link to="/new" className={btnClass("primary", "h-11 w-auto px-6 text-[15px]")}>
                  دبّر مشوار
                </Link>
              )}
            </EmptyCard>
          )}
        </Card>
      )}

      {thisMonth.length > 0 && (
        <section className="rounded-[24px] bg-primary p-5 text-primary-foreground" aria-label="هالشهر مع دبّرها">
          <h2 className="text-[17px] font-bold">هالشهر مع دبّرها</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              [num(thisMonth.length), "رحلة"],
              [num(monthStops), "محطة"],
              monthMin > 0 ? [dur(monthMin), "وقت وفّرته"] : monthSar > 0 ? [sar(Math.round(monthSar)), "وفّرتها"] : [dur(thisMonth.reduce((t, x) => t + x.total_minutes, 0)), "وقت مشاويرك"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-[16px] bg-primary-foreground/10 py-2.5">
                <div className="text-lg font-bold">{value}</div>
                <div className="text-[11px] opacity-80">{label}</div>
              </div>
            ))}
          </div>
          {monthMin > 0 && monthSar > 0 && (
            <p className="mt-3 text-xs opacity-85">ووفّرت {sar(Math.round(monthSar))} عن ترتيبها بالدور وأقرب فرع.</p>
          )}
        </section>
      )}

      {offers.length > 0 && (
      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold">عروض هالأسبوع قريبة منك</h2>
            <p className="text-xs text-muted-foreground">آخر تحديث: {updated ? updatedLabel(updated) : "…"}</p>
          </div>
          <DemoBadge>تجريبية</DemoBadge>
        </div>
        <ul className="mt-2 divide-y divide-card-border">
          {offers.map(({ offer, store, product, price }) => {
            const label = product?.name_ar ?? offer.title_ar;
            const done = postponed.some((p) => p.label === label && !p.from_trip_id);
            const deal =
              offer.offer_price_sar !== null
                ? price !== null
                  ? `${num(offer.offer_price_sar)} بدل ${sar(price)}`
                  : sar(offer.offer_price_sar)
                : `خصم ${num(offer.discount_pct ?? 0)}٪`;
            return (
              <li key={offer.id} className="flex items-center gap-3 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-soft">
                  <CatIcon cat={asCat(store.category)} className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{offer.title_ar}</div>
                  <div className="text-xs text-muted-foreground">
                    {store.name} · {deal}
                  </div>
                </div>
                <IconBtn
                  label={done ? `${offer.title_ar} مضاف لمشوارك` : `أضف ${offer.title_ar} لمشوارك الجاي`}
                  disabled={done}
                  className={done ? "border-lime bg-lime-light" : undefined}
                  onClick={async () => {
                    if (await run(() => addPostponed(label, store.category))) toast("أضفناه لمشوارك الجاي");
                  }}
                >
                  {done ? <Check className="size-5" /> : <Plus className="size-5" />}
                </IconBtn>
              </li>
            );
          })}
        </ul>
        <p className="pt-1 text-xs text-muted-foreground">اضغط + ونضيفه لمشوارك الجاي.</p>
      </Card>
      )}
    </main>
  );
}
