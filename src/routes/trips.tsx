import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, Delete, MessageSquareText, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Btn, Card, CatIcon, Sheet, Switch } from "@/components/app/ui";
import { dur, num, sar, stopsWord, toAr } from "@/lib/format";
import { CATS, type Cat } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/trips")({
  head: () => seo("رحلاتك ومصاريفك", "شوف كم صرفت في مشاويرك، وين راحت فلوسك، وآخر رحلاتك."),
  component: Trips,
});

type Period = "month" | "last" | "all";
type SpendCat = "market" | "gift" | "coffee" | "pharmacy";
const SPEND_CATS: SpendCat[] = ["market", "gift", "coffee", "pharmacy"];
const PERIODS: { id: Period; label: string }[] = [
  { id: "month", label: "هالشهر" },
  { id: "last", label: "الشهر اللي فات" },
  { id: "all", label: "كل الوقت" },
];
const BASE: Record<Period, { saved: number; trips: number; stops: number; hours: number; cats: Record<SpendCat, number> }> = {
  month: { saved: 310, trips: 12, stops: 34, hours: 9, cats: { market: 620, gift: 310, coffee: 190, pharmacy: 120 } },
  last: { saved: 240, trips: 9, stops: 27, hours: 7, cats: { market: 500, gift: 220, coffee: 160, pharmacy: 100 } },
  all: { saved: 1380, trips: 51, stops: 148, hours: 38, cats: { market: 2700, gift: 1300, coffee: 900, pharmacy: 560 } },
};
const asSpendCat = (c: Cat): SpendCat => (c === "other" ? "market" : c);

function Trips() {
  const app = useApp();
  const [period, setPeriod] = useState<Period>("month");
  const [shortcut, setShortcut] = useState(false);
  const [adding, setAdding] = useState(false);

  const base = BASE[period];
  const cats = { ...base.cats };
  let tripCount = base.trips;
  let stopCount = base.stops;
  if (period !== "last") {
    for (const e of app.manual) cats[asSpendCat(e.cat)] += e.amount;
    for (const t of app.trips.filter((x) => x.isNew)) {
      tripCount += 1;
      stopCount += t.stops;
      for (const c of SPEND_CATS) cats[c] += t.spend[c] ?? 0;
    }
  }
  const total = SPEND_CATS.reduce((t, c) => t + cats[c], 0);
  const max = Math.max(...SPEND_CATS.map((c) => cats[c]), 1);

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

      <section className="rounded-[24px] bg-primary p-5 text-primary-foreground">
        <div className="text-xs opacity-80">صرفت في مشاويرك</div>
        <div className="mt-1 text-[40px] font-bold leading-tight">
          {num(total)} <span className="text-base font-medium opacity-80">ر.س</span>
        </div>
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-lime px-3 py-1 text-xs font-bold text-foreground">
          <ArrowDown className="size-3.5" aria-hidden /> وفّرت {sar(base.saved)} مع دبّرها
        </span>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            [num(tripCount), "رحلة"],
            [num(stopCount), "محطة"],
            [`${num(base.hours)} س`, "وقت وفّرته"],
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
        <ul className="mt-3 space-y-3">
          {SPEND_CATS.map((c, i) => (
            <li key={c} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-soft">
                <CatIcon cat={c} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{CATS[c].short}</span>
                  <span className="font-bold">{sar(cats[c])}</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-soft">
                  <div
                    className={cn("h-full rounded-full", i === 0 ? "bg-primary" : "bg-lime")}
                    style={{ width: `${(cats[c] / max) * 100}%` }}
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
            <h2 className="text-[17px] font-bold">سجّل مصاريفك تلقائي</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {app.autoOn
                ? "شغّال: أي رسالة شراء جديدة من بنكك تنضاف هنا لحالها."
                : "اختياري: ركّب اختصار الآيفون، وأي رسالة شراء من بنكك تنضاف هنا لحالها."}
            </p>
          </div>
          <Switch
            checked={app.autoOn}
            label="سجّل مصاريفك تلقائي"
            onChange={(on) => (on ? setShortcut(true) : app.setAutoOn(false))}
          />
        </div>
        <Btn variant="secondary" className="mt-3 h-12 text-[15px] font-medium" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden /> أضف مصروف بنفسك
        </Btn>
      </section>

      {app.expenses.length > 0 && (
        <Card>
          <h2 className="text-[17px] font-bold">آخر مصاريفك</h2>
          <ul className="mt-1 divide-y divide-card-border">
            {app.expenses.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-soft">
                  <CatIcon cat={e.cat} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{e.title}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {e.when}
                    <span className={cn("rounded-full px-2 py-0.5 font-bold text-foreground", e.source === "bank" ? "bg-lime-light" : "bg-soft")}>
                      {e.source === "bank" ? "من رسالة البنك" : "يدوي"}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 font-bold">{sar(e.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="text-[17px] font-bold">آخر رحلاتك</h2>
        <ul className="mt-1 divide-y divide-card-border">
          {app.trips.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{t.cats}</div>
                <div className="text-xs text-muted-foreground">
                  {t.date} · {stopsWord(t.stops)} · {dur(t.minutes)}
                </div>
              </div>
              <span className="shrink-0 font-bold">{sar(t.cost)}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Sheet open={shortcut} onOpenChange={setShortcut} title="ركّب اختصار المصاريف بخطوتين">
        <ol className="space-y-3">
          {[
            "اضغط «أضف الاختصار» ويفتح لك تطبيق الاختصارات في الآيفون.",
            "اختر اسم بنكك كمرسل، وخلّه يشتغل بدون ما يسألك.",
          ].map((step, i) => (
            <li key={step} className="flex items-start gap-3 rounded-[20px] border-[1.5px] border-card-border bg-card p-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-lime text-sm font-bold">{toAr(i + 1)}</span>
              <span className="pt-1 text-sm leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 rounded-[18px] bg-soft p-3 text-xs leading-relaxed text-muted-foreground">
          يرسل لنا رسائل الشراء الجديدة بس، ونطلع منها المبلغ والمحل والتاريخ. تقدر توقفه من الاختصارات متى ما تبي.
        </p>
        <div className="mt-4 space-y-2">
          <Btn
            onClick={() => {
              app.setAutoOn(true);
              setShortcut(false);
              toast("شغّلنا تسجيل المصاريف التلقائي");
            }}
          >
            أضف الاختصار
          </Btn>
          <Btn
            variant="secondary"
            onClick={() => {
              setShortcut(false);
              setAdding(true);
            }}
          >
            لا، بضيفها بنفسي
          </Btn>
        </div>
      </Sheet>

      {adding && <AddExpense onClose={() => setAdding(false)} />}
    </main>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

function AddExpense({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState<SpendCat>("market");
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
        {SPEND_CATS.map((c) => (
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
        onClick={() => {
          app.addExpense(value, cat);
          toast("حفظنا المصروف");
          onClose();
        }}
      >
        {valid ? "احفظ المصروف" : "اكتب المبلغ أول"}
      </Btn>
    </Sheet>
  );
}
