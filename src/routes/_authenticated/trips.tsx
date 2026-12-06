import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, Delete, MessageSquareText, Plus, Route as RouteIcon, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Btn, btnClass, Card, CatIcon, EmptyCard, Sheet, Switch } from "@/components/app/ui";
import { addExpense, doneTripsQuery, expensesQuery, useRun } from "@/lib/db";
import { dayLabel, dur, num, sar, stopsWord, toAr } from "@/lib/format";
import { asCat, CATS, type Cat } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/trips")({
  head: () => seo("رحلاتك ومصاريفك", "شوف كم صرفت في مشاويرك، وين راحت فلوسك، وآخر رحلاتك."),
  component: Trips,
});

type Period = "month" | "last" | "all";
const BASE_CATS: Cat[] = ["supermarket", "gift", "coffee", "pharmacy"];
const TILE_CATS: Cat[] = ["supermarket", "coffee", "gift", "pharmacy"];
const PERIODS: { id: Period; label: string }[] = [
  { id: "month", label: "هالشهر" },
  { id: "last", label: "الشهر اللي فات" },
  { id: "all", label: "كل الوقت" },
];
const SOURCE_TAG: Record<string, string> = { shortcut: "من رسالة البنك", manual: "يدوي", trip_estimate: "من رحلة" };

/** Whether a date falls in the chosen period (calendar months). */
function inPeriod(iso: string, period: Period, now = new Date()) {
  if (period === "all") return true;
  const d = new Date(iso);
  const months = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
  return months === (period === "month" ? 0 : 1);
}

function Trips() {
  const { data: allExpenses = [] } = useQuery(expensesQuery);
  const { data: allTrips = [] } = useQuery(doneTripsQuery);
  const [period, setPeriod] = useState<Period>("month");
  const [adding, setAdding] = useState(false);

  const expenses = allExpenses.filter((e) => inPeriod(e.spent_at, period));
  const trips = allTrips.filter((t) => inPeriod(t.created_at, period));
  const byCat = new Map<Cat, number>();
  for (const e of expenses) byCat.set(asCat(e.category), (byCat.get(asCat(e.category)) ?? 0) + e.amount_sar);
  const shownCats = byCat.has("bakery") ? [...BASE_CATS, "bakery" as const] : BASE_CATS;
  const total = expenses.reduce((t, e) => t + e.amount_sar, 0);
  const max = Math.max(...shownCats.map((c) => byCat.get(c) ?? 0), 1);
  // Saved = how much shorter and cheaper each finished trip was than doing the errands in the order written, nearest branch each.
  const savedSar = trips.reduce((t, x) => t + x.saved_sar, 0);
  const savedMin = trips.reduce((t, x) => t + x.saved_min, 0);
  const stopCount = trips.reduce((t, x) => t + x.trip_stops.length, 0);

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <h1 className="text-[26px] font-bold">رحلاتك ومصاريفك</h1>

      <div role="radiogroup" aria-label="الفترة" className="flex gap-2 overflow-x-auto">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={period === p.id}
            onClick={() => setPeriod(p.id)}
            className={cn(
              "h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-medium",
              period === p.id ? "border-primary bg-primary font-bold text-primary-foreground" : "border-border bg-card",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {allTrips.length === 0 && allExpenses.length === 0 && (
        <Card>
          <EmptyCard Icon={RouteIcon} title="ما عندك رحلات للحين" text="أول ما تخلّص مشوار، تلقى هنا كم صرفت وكم وفّرت.">
            <Link to="/new" className={btnClass("primary", "h-11 w-auto px-6 text-[15px]")}>
              دبّر أول مشوار
            </Link>
          </EmptyCard>
        </Card>
      )}

      <section className="rounded-[24px] bg-primary p-5 text-primary-foreground">
        <div className="text-xs opacity-80">صرفت في مشاويرك</div>
        <div className="mt-1 text-[40px] font-bold leading-tight">
          {num(Math.round(total))} <span className="text-base font-medium opacity-80">ر.س</span>
        </div>
        {savedSar > 0 && (
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-lime px-3 py-1 text-xs font-bold text-foreground">
            <ArrowDown className="size-3.5" aria-hidden /> وفّرت {sar(Math.round(savedSar))} مع دبّرها
          </span>
        )}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            [num(trips.length), "رحلة"],
            [num(stopCount), "محطة"],
            savedMin > 0 ? [dur(savedMin), "وقت وفّرته"] : [dur(trips.reduce((t, x) => t + x.total_minutes, 0)), "وقت مشاويرك"],
          ].map(([value, label]) => (
            <div key={label} className="rounded-[16px] bg-primary-foreground/10 py-2.5">
              <div className="text-lg font-bold">{value}</div>
              <div className="text-[11px] opacity-80">{label}</div>
            </div>
          ))}
        </div>
      </section>

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-bold">وين راحت فلوسك؟</h2>
          <span className="text-xs text-muted-foreground">حسب النوع</span>
        </div>
        {total === 0 && (
          <EmptyCard Icon={Wallet} title="ما سجّلنا مصاريف في هالفترة" text="تنضاف لحالها لما تخلّص مشوار، أو أضفها بنفسك من تحت." />
        )}
        <ul className={cn("mt-3 space-y-3", total === 0 && "hidden")}>
          {shownCats.map((c, i) => (
            <li key={c} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-soft">
                <CatIcon cat={c} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{CATS[c].short}</span>
                  <span className="font-bold">{sar(Math.round(byCat.get(c) ?? 0))}</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-soft">
                  <div
                    className={cn("h-full rounded-full", i === 0 ? "bg-primary" : "bg-lime")}
                    style={{ width: `${((byCat.get(c) ?? 0) / max) * 100}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <section className="rounded-[24px] bg-lime-light p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-primary text-lime">
            <MessageSquareText className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="flex flex-wrap items-center gap-2 text-[17px] font-bold">
              سجّل مصاريفك تلقائي
              <span className="rounded-full bg-demo px-2 py-0.5 text-[11px] font-bold text-demo-foreground">قريبًا</span>
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              نشتغل عليها. للحين أضف مصاريفك بنفسك من الزر تحت.
            </p>
          </div>
          <Switch checked={false} disabled label="سجّل مصاريفك تلقائي (قريبًا)" onChange={() => {}} />
        </div>
        <Btn variant="secondary" className="mt-3 h-12 text-[15px] font-medium" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden /> أضف مصروف بنفسك
        </Btn>
      </section>

      {expenses.length > 0 && (
        <Card>
          <h2 className="text-[17px] font-bold">آخر مصاريفك</h2>
          <ul className="mt-1 divide-y divide-card-border">
            {expenses.slice(0, 8).map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-soft">
                  <CatIcon cat={asCat(e.category)} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{e.merchant ?? CATS[asCat(e.category)].short}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {dayLabel(e.spent_at)}
                    <span className={cn("rounded-full px-2 py-0.5 font-bold text-foreground", e.source === "shortcut" ? "bg-lime-light" : "bg-soft")}>
                      {SOURCE_TAG[e.source] ?? "يدوي"}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 font-bold">{sar(e.amount_sar)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="text-[17px] font-bold">آخر رحلاتك</h2>
        {trips.length === 0 && (
          <EmptyCard Icon={RouteIcon} title="ما عندك رحلات في هالفترة" text="اكتب مشاويرك وندبّرها لك في رحلة وحدة.">
            <Link to="/new" className={btnClass("secondary", "h-11 w-auto px-6 text-[15px] font-medium")}>
              دبّر مشوار
            </Link>
          </EmptyCard>
        )}
        <ul className="mt-1 divide-y divide-card-border">
          {trips.slice(0, 10).map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">
                  {[...new Set(t.trip_stops.map((s) => CATS[asCat(s.category)].short))].join("، ")}
                </div>
                <div className="text-xs text-muted-foreground">
                  {dayLabel(t.created_at)} · {stopsWord(t.trip_stops.length)} · {dur(t.total_minutes)}
                </div>
              </div>
              <span className="shrink-0 font-bold">{sar(t.actual_cost_sar ?? t.est_cost_sar)}</span>
            </li>
          ))}
        </ul>
      </Card>


      {adding && <AddExpense onClose={() => setAdding(false)} />}
    </main>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

function AddExpense({ onClose }: { onClose: () => void }) {
  const run = useRun();
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState<Cat>("supermarket");
  const value = Number(amount);
  const valid = amount !== "" && value > 0;

  const press = (key: string) =>
    setAmount((a) => {
      if (key === "del") return a.slice(0, -1);
      if (key === ".") return a.includes(".") || a === "" ? a : `${a}.`;
      if (a.replace(".", "").length >= 6) return a;
      return a === "0" ? key : a + key;
    });

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="أضف مصروف">
      <div className="text-center" aria-live="polite">
        <span className={cn("text-[48px] font-bold leading-tight", !amount && "text-disabled")}>{toAr(amount || "0")}</span>{" "}
        <span className="text-lg text-muted-foreground">ر.س</span>
      </div>
      <div role="radiogroup" aria-label="نوع المصروف" className="mt-3 grid grid-cols-4 gap-2">
        {TILE_CATS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={cat === c}
            onClick={() => setCat(c)}
            className={cn(
              "flex h-[68px] flex-col items-center justify-center gap-1 rounded-[18px] border-2 text-xs font-bold",
              cat === c ? "border-primary bg-lime-light" : "border-card-border bg-card font-medium",
            )}
          >
            <CatIcon cat={c} className="size-5" />
            {CATS[c].short}
          </button>
        ))}
      </div>
      <div dir="ltr" className="mt-3 grid grid-cols-3 gap-2">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            aria-label={k === "del" ? "امسح" : k === "." ? "فاصلة عشرية" : toAr(k)}
            onClick={() => press(k)}
            className="grid h-[52px] place-items-center rounded-[16px] bg-card text-xl font-bold active:bg-soft"
          >
            {k === "del" ? <Delete className="size-5" /> : toAr(k)}
          </button>
        ))}
      </div>
      <Btn
        className="mt-4"
        disabled={!valid}
        onClick={async () => {
          if (await run(() => addExpense(value, cat))) {
            toast("حفظنا المصروف");
            onClose();
          }
        }}
      >
        {valid ? "احفظ المصروف" : "اكتب المبلغ أول"}
      </Btn>
    </Sheet>
  );
}
