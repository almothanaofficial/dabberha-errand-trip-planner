import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, Heart, Map as MapIcon, Navigation, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { MapArt, routePoints } from "@/components/app/map-art";
import { Btn, btnClass, Card, CatIcon, Chip, DemoBadge, EmptyState, Sheet } from "@/components/app/ui";
import { dur, durLong, minutesWord, num, sar, stopsWord, toAr } from "@/lib/format";
import { CATS, checkPlan, STORES, storesFor, type Stop, type Store } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/plan")({
  head: () => seo("دبّرناها لك!", "خطة مشوارك: المحطات، التكلفة المتوقعة، والمدة كلها."),
  component: PlanScreen,
});

const mapsUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${q} الرياض`)}`;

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
  const [editing, setEditing] = useState<Stop | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 1500);
    return () => clearTimeout(timer);
  }, [flash]);

  const { stops } = app;
  if (!stops || stops.length === 0) {
    return <EmptyState text="ما عندك خطة للحين. اكتب مشاويرك وندبّرها لك." to="/new" cta="دبّر مشوار جديد" />;
  }
  const check = checkPlan(stops, app.budget, app.available);
  if (check.overTime) return <ShortTime stops={stops} />;

  return (
    <main className="flex min-h-dvh flex-col px-5">
      <header className="flex items-center gap-2 pt-6">
        <h1 className="text-[26px] font-bold leading-tight">دبّرناها لك!</h1>
        <DemoBadge />
        <span className="flex-1" />
        <Link
          to="/review"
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
        {stopsWord(stops.length)} · {num(check.km)} كم · يبقى لك {minutesWord(check.remainingMin)}
      </p>

      <ol className="mt-4 space-y-3">
        {stops.map((stop, i) => {
          const fav = app.favs.some((f) => f.id === stop.id);
          return (
            <li key={stop.stopId}>
              <Card className={cn("flex gap-3", flash === stop.stopId && "flash-lime")}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime text-base font-bold">{toAr(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CatIcon cat={stop.cat} className="size-3.5" />
                    <span className="truncate">{stop.label}</span>
                  </div>
                  <h2 className="text-[19px] font-bold leading-snug">{stop.name}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {sar(stop.price)} تقريبًا · محدّث اليوم · {minutesWord(stop.visit)} زيارة · {minutesWord(stop.drive)} طريق
                  </p>
                  <p className="mt-2 text-sm leading-relaxed">{stop.why}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Chip aria-label={`عدّل محطة ${stop.name}`} onClick={() => setEditing(stop)}>
                    <Pencil className="size-3.5" aria-hidden /> عدّل
                  </Chip>
                  <button
                    type="button"
                    aria-pressed={fav}
                    aria-label={fav ? `شيل ${stop.name} من مفضلتك` : `احفظ ${stop.name} في مفضلتك`}
                    onClick={() => toast(app.toggleFav(stop) ? "حفظنا المحل في مفضلتك" : "شلنا المحل من مفضلتك")}
                    className={cn(
                      "grid size-11 place-items-center rounded-full border-[1.5px]",
                      fav ? "border-primary bg-primary text-lime" : "border-card-border bg-card",
                    )}
                  >
                    <Heart className="size-5" fill={fav ? "currentColor" : "none"} />
                  </button>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      <Chip className="mt-4 self-start" onClick={() => navigate({ to: "/planning" })}>
        <RefreshCw className="size-4" aria-hidden /> خلّنا نرتّبها من جديد
      </Chip>

      <MapArt h={270} points={routePoints(stops.map((s) => s.cat), "wide")} className="mt-4 rounded-[24px]" />

      <div className="sticky bottom-0 z-10 -mx-5 mt-4 space-y-3 bg-linear-to-t from-background from-80% to-transparent px-5 pb-5 pt-6">
        <Btn
          onClick={() => {
            app.setTripIndex(0);
            navigate({ to: "/drive" });
          }}
        >
          <Navigation className="size-5" aria-hidden /> يلا ننطلق
        </Btn>
        <a
          href={mapsUrl(stops.map((s) => s.name).join(" "))}
          target="_blank"
          rel="noreferrer"
          className={btnClass("secondary", "font-medium")}
        >
          <MapIcon className="size-5" aria-hidden /> افتح الرحلة في قوقل ماب
        </a>
      </div>

      {editing && (
        <EditSheet
          stop={editing}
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

function EditSheet({ stop, onClose, onDone }: { stop: Stop; onClose: () => void; onDone: (flashId?: string) => void }) {
  const app = useApp();
  const [picked, setPicked] = useState(stop.id);
  const [custom, setCustom] = useState("");

  const known = storesFor(stop.cat);
  const current: Store[] = known.some((s) => s.id === stop.id) ? [] : [stop];
  const favIds = app.favs.map((f) => f.id);
  const options = [...current, ...known].sort((a, b) => Number(favIds.includes(b.id)) - Number(favIds.includes(a.id)));

  const confirm = () => {
    const name = custom.trim();
    if (name) {
      // Typed store: the nearest branch, keeping this stop's estimate.
      app.replaceStop(stop.stopId, {
        id: `custom-${name}`,
        cat: stop.cat,
        name: `${name} · أقرب فرع`,
        price: stop.price,
        visit: stop.visit,
        drive: 8,
        why: "المحل اللي اخترته بنفسك، أقرب فرع على طريقك.",
      });
    } else {
      const store = options.find((o) => o.id === picked);
      if (store && store.id !== stop.id) {
        const { id, cat, name: storeName, price, visit, drive, why } = store;
        app.replaceStop(stop.stopId, { id, cat, name: storeName, price, visit, drive, why });
      }
    }
    onDone(stop.stopId);
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`بدّل محطة ${CATS[stop.cat].short}`}
      description="مفضلتك أول، وبعدها أماكن قريبة على طريقك."
    >
      <div role="radiogroup" aria-label="المحلات المتاحة" className="space-y-2">
        {options.map((o) => {
          const on = !custom.trim() && picked === o.id;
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
                  {o.id === stop.id && " · الحالي"}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {sar(o.price)} تقريبًا · {minutesWord(o.visit + o.drive)}
                  {favIds.includes(o.id) && (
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
          onClick={() => {
            app.removeStop(stop.stopId);
            onDone();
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
function ShortTime({ stops }: { stops: Stop[] }) {
  const app = useApp();
  const check = checkPlan(stops, app.budget, app.available);
  const over = -check.remainingMin;
  const closer = STORES.find((s) => s.id === "m2");
  const market = stops.find((s) => s.cat === "market");

  const options: { id: string; label: string; apply: () => void }[] = [];
  if (stops.length > 1) {
    for (const s of stops.filter((x) => x.cat !== "market")) {
      options.push({
        id: `postpone-${s.stopId}`,
        label: `أجّل ${CATS[s.cat].the} · توفّر ${dur(s.visit + s.drive)}`,
        apply: () => app.postponeStop(s.stopId),
      });
    }
  }
  if (market && closer && market.id !== closer.id) {
    const saved = market.visit + market.drive - closer.visit - closer.drive;
    const diff = closer.price - market.price;
    if (saved > 0) {
      options.push({
        id: "closer",
        label: `اختار سوبرماركت أقرب · توفّر ${dur(saved)} والسعر ${diff >= 0 ? "+" : "−"}${sar(Math.abs(diff))}`,
        apply: () => app.replaceStop(market.stopId, closer),
      });
    }
  }
  const extra = Math.ceil(over / 15) * 15;
  options.push({
    id: "more-time",
    label: `زِد وقتك ${minutesWord(extra)}`,
    apply: () => app.setExtraMin((m) => m + extra),
  });

  const [picked, setPicked] = useState(options[0]?.id ?? "more-time");
  const choice = options.find((o) => o.id === picked) ?? options[0];

  return (
    <main className="flex min-h-dvh flex-col px-5 pb-5">
      <header className="flex items-center gap-2 pt-6">
        <h1 className="flex-1 text-[26px] font-bold leading-tight">الوقت ما يكفي</h1>
        <Link
          to="/review"
          aria-label="ارجع"
          className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-card-border bg-card"
        >
          <ArrowLeft className="size-5" />
        </Link>
      </header>
      <section className="mt-4 rounded-[24px] bg-lime-light p-5">
        <h2 className="text-xl font-bold">وقتك ما يكفي كل المشاوير</h2>
        <p className="mt-1 text-sm leading-relaxed">
          الخطة تحتاج {dur(check.minutes)} وعندك {durLong(app.available)}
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
          onClick={() => {
            choice?.apply();
            toast("حدّثنا الخطة");
          }}
        >
          حدّث الخطة
        </Btn>
      </div>
    </main>
  );
}
