import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Hourglass, Plus, RefreshCw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Card, CatIcon, Chip, DemoBadge, IconBtn } from "@/components/app/ui";
import { addPostponed, catalogQuery, doneTripsQuery, postponedQuery, profileQuery, removePostponed, useRun } from "@/lib/db";
import { dayLabel, dur, num, sar, stopsWord, updatedLabel } from "@/lib/format";
import { asCat, CATS, DEMO_CENTER, nearbyOffers, todayISO } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => seo("الرئيسية", "اكتب مشوارك اليوم، وشوف آخر رحلاتك وعروض هالأسبوع القريبة منك."),
  component: HomeScreen,
});

function HomeScreen() {
  const app = useApp();
  const navigate = useNavigate();
  const run = useRun();
  const { data: profile } = useQuery(profileQuery);
  const { data: catalog } = useQuery(catalogQuery);
  const { data: postponed = [] } = useQuery(postponedQuery);
  const last = useQuery(doneTripsQuery).data?.[0];
  const reminder = postponed[0];

  const home = profile?.home_lat != null && profile.home_lng != null ? { lat: profile.home_lat, lng: profile.home_lng } : DEMO_CENTER;
  const offers = catalog ? nearbyOffers(catalog, home, profile?.default_radius_km ?? 7, todayISO()) : [];
  const updated = catalog?.prices.reduce((max, p) => (p.updated_at > max ? p.updated_at : max), "");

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
        <span className="min-w-0 flex-1 truncate text-base text-muted-foreground">وش مشوارك اليوم؟</span>
        <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-primary text-lime">
          <Send className="size-5 -scale-x-100" aria-hidden />
        </span>
      </Link>

      {reminder && (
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
      )}

      {last && (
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
      )}

      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold">عروض هالأسبوع قريبة منك</h2>
            <p className="text-xs text-muted-foreground">آخر تحديث: {updated ? updatedLabel(updated) : "…"}</p>
          </div>
          <DemoBadge>تجريبية</DemoBadge>
        </div>
        {catalog && offers.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground">ما فيه عروض قريبة منك هالأسبوع.</p>
        )}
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
    </main>
  );
}
