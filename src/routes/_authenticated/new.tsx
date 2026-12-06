import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Clock, LocateFixed, MapPin, Scale, Sparkles, Tag, Wallet, Zap } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Btn, Card, IconBtn, ScreenHeader, Sheet, StickyFooter } from "@/components/app/ui";
import { digitsOnly, parseNum, toAr } from "@/lib/format";
import { catalogQuery, profileQuery } from "@/lib/db";
import { canReview, itemsFromGroups, localAmounts, parseErrands, type Priority } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { understandRequest } from "@/lib/trip.functions";
import { cn } from "@/lib/utils";
import { EXAMPLE_TEXT, useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/new")({
  head: () => seo("وش مشاويرك اليوم؟", "اكتب مشاويرك وميزانيتك ووقتك، ونرتّبها لك في رحلة وحدة."),
  component: NewTrip,
});

const fieldClass =
  "w-full rounded-[18px] border-[1.5px] border-border bg-card px-4 text-base outline-hidden placeholder:text-muted-foreground focus:border-primary";

const PRIORITIES: { id: Priority; label: string; Icon: typeof Zap }[] = [
  { id: "fast", label: "الأسرع", Icon: Zap },
  { id: "cheap", label: "الأوفر", Icon: Tag },
  { id: "balanced", label: "المتوازن", Icon: Scale },
];

/** A field we filled from the request text. */
const AUTO = "border-lime bg-lime-light";

/** Pick from the list or type any number. */
function Combo({
  label,
  unit,
  value,
  options,
  onChange,
  auto,
}: {
  label: string;
  unit: string;
  value: string;
  options: number[];
  onChange: (v: string) => void;
  /** filled from the request text */
  auto?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <div className={cn("flex h-[54px] items-center rounded-[18px] border-[1.5px] focus-within:border-primary", auto ? AUTO : "border-border bg-card")}>
        <input
          aria-label={label}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(digitsOnly(e.target.value).slice(0, 3))}
          className="h-full min-w-0 flex-1 bg-transparent ps-4 text-lg font-bold outline-hidden"
        />
        <span className="text-sm text-muted-foreground">{unit}</span>
        <button
          type="button"
          aria-label={`افتح قائمة ${label}`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="grid h-full w-11 shrink-0 place-items-center text-muted-foreground"
        >
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-[58px] z-20 max-h-60 overflow-y-auto rounded-[18px] border-[1.5px] border-card-border bg-card p-1 shadow-float"
        >
          {options.map((o) => (
            <li key={o}>
              <button
                type="button"
                role="option"
                aria-selected={toAr(o) === value}
                onClick={() => {
                  onChange(toAr(o));
                  setOpen(false);
                }}
                className={cn(
                  "flex h-11 w-full items-center justify-between rounded-[14px] px-3 text-base font-medium",
                  toAr(o) === value && "bg-lime-light font-bold",
                )}
              >
                {toAr(o)} <span className="text-xs text-muted-foreground">{unit}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Label({ Icon, children }: { Icon?: typeof Zap; children: string }) {
  return (
    <div className="mb-2 flex items-center gap-2 text-[15px] font-bold">
      {Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </div>
  );
}

function NewTrip() {
  const app = useApp();
  const { draft, patchDraft } = app;
  const navigate = useNavigate();
  const [askLocation, setAskLocation] = useState(false);
  const startRef = useRef<HTMLInputElement>(null);
  const { data: catalog } = useQuery(catalogQuery);
  const { data: profile } = useQuery(profileQuery);

  const qc = useQueryClient();
  const understand = useServerFn(understandRequest);
  const [busy, setBusy] = useState(false);

  // Uses the device location for this trip only. If that fails: what the user typed, else the saved home.
  const locate = () => {
    setAskLocation(false);
    const fallback = () => {
      if (draft.start.trim() && draft.originLat === null) {
        toast("ما قدرنا نحدد موقعك، بنبدأ من الحي اللي كتبته");
      } else if (profile?.home_lat != null && profile.home_lng != null) {
        patchDraft({ start: `البيت · ${profile.home_label ?? ""}`, originLat: profile.home_lat, originLng: profile.home_lng });
        toast("ما قدرنا نحدد موقعك، بنبدأ من بيتك");
      } else {
        toast("ما قدرنا نحدد موقعك، اكتب الحي بنفسك");
        startRef.current?.focus();
      }
    };
    if (!("geolocation" in navigator)) return fallback();
    navigator.geolocation.getCurrentPosition(
      (pos) => patchDraft({ start: "موقعك الحالي", originLat: pos.coords.latitude, originLng: pos.coords.longitude }),
      fallback,
      { timeout: 10_000, maximumAge: 60_000, enableHighAccuracy: true },
    );
  };

  // One AI call per request; the same text is never sent twice in a session.
  const review = async () => {
    if (!catalog) return;
    const text = draft.text.trim();
    setBusy(true);
    const answer = await qc
      .fetchQuery({ queryKey: ["understand", text], queryFn: () => understand({ data: { text } }), staleTime: Infinity, gcTime: Infinity })
      .catch(() => ({ understood: null }));
    const got = answer.understood;
    const parsed = got ? itemsFromGroups(got.groups, catalog.products) : parseErrands(text, catalog.products);
    if (got) {
      app.fillFromText(got.budget_sar, got.time_min, { budget: got.budget_open, time: got.time_open });
    } else {
      qc.removeQueries({ queryKey: ["understand", text] });
      const plain = localAmounts(text);
      app.fillFromText(plain.budget, plain.time, { budget: plain.budgetOpen, time: plain.timeOpen });
      toast("فهمناها على السريع هالمرة، راجع الأغراض وعدّل اللي تبي");
    }
    app.setItems(parsed.items);
    app.setMarketOpen(parsed.marketOpen);
    app.setQuestion(got?.unclear_time ?? null);
    setBusy(false);
    navigate({ to: "/review" });
  };

  const ready = canReview({
    text: draft.text,
    start: draft.start,
    hours: parseNum(draft.hours),
    minutes: parseNum(draft.minutes),
    timeOpen: draft.timeOpen,
  });

  return (
    <main className="flex min-h-dvh flex-col px-5">
      <ScreenHeader title="وش مشاويرك اليوم؟" backTo="/home" />
      <button
        type="button"
        className="mt-1 min-h-11 self-end text-[15px] font-bold underline decoration-lime decoration-2 underline-offset-4"
        onClick={() => patchDraft({ text: EXAMPLE_TEXT })}
      >
        جرّب المثال
      </button>

      <Card className="mt-1 space-y-5">
        <div>
          <Label>مشاويرك</Label>
          <textarea
            aria-label="مشاويرك"
            rows={3}
            value={draft.text}
            onChange={(e) => patchDraft({ text: e.target.value })}
            placeholder="مثلًا: أبي حليب وبيض وخبز، وهدية، وأمر على كوفي."
            className={cn(fieldClass, "resize-none py-3 leading-relaxed")}
          />
        </div>

        <div>
          <Label Icon={Wallet}>كم ميزانيتك؟</Label>
          <div className={cn("flex h-[54px] items-center rounded-[18px] border-[1.5px] px-4 focus-within:border-primary", app.auto.budget ? AUTO : "border-border bg-card")}>
            <input
              aria-label="كم ميزانيتك؟"
              inputMode="numeric"
              value={draft.budgetOpen ? "مفتوحة" : draft.budget}
              onChange={(e) => app.editField("budget", { budget: digitsOnly(e.target.value).slice(0, 6) })}
              className="h-full min-w-0 flex-1 bg-transparent text-lg font-bold outline-hidden"
            />
            {!draft.budgetOpen && <span className="text-sm text-muted-foreground">ر.س</span>}
          </div>
        </div>

        <div>
          <Label Icon={Clock}>كم عندك وقت؟</Label>
          {draft.timeOpen ? (
            <button
              type="button"
              onClick={() => app.editField("time", {})}
              className={cn("flex h-[54px] w-full items-center justify-between rounded-[18px] border-[1.5px] px-4 text-lg font-bold", app.auto.time ? AUTO : "border-border bg-card")}
            >
              مفتوحة <span className="text-sm font-medium text-muted-foreground">حدّد وقت</span>
            </button>
          ) : (
          <div className="grid grid-cols-2 gap-2">
            <Combo label="الساعات" unit="ساعة" value={draft.hours} options={[0, 1, 2, 3, 4, 5]} auto={app.auto.time} onChange={(hours) => app.editField("time", { hours })} />
            <Combo label="الدقائق" unit="دقيقة" value={draft.minutes} options={[0, 15, 30, 45]} auto={app.auto.time} onChange={(minutes) => app.editField("time", { minutes })} />
          </div>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            اختار من القائمة أو اكتب الرقم بنفسك. تقدر تحط دقائق بس.
          </p>
          {(app.auto.budget || app.auto.time) && (
            <p className="mt-1 text-xs font-medium leading-relaxed">أخذنا {[app.auto.budget && "الميزانية", app.auto.time && "الوقت"].filter(Boolean).join(" و")} من كلامك، وتقدر تغيّرها.</p>
          )}
        </div>

        <div>
          <Label Icon={MapPin}>من وين بتبدأ؟</Label>
          <div className="flex gap-2">
            <input
              ref={startRef}
              aria-label="من وين بتبدأ؟"
              value={draft.start}
              onChange={(e) => patchDraft({ start: e.target.value, originLat: null, originLng: null })}
              placeholder="اكتب الحي أو حدّد موقعك"
              className={cn(fieldClass, "h-[54px] min-w-0 flex-1")}
            />
            <IconBtn label="حدّد موقعي" className="size-[54px] rounded-[18px]" onClick={() => setAskLocation(true)}>
              <LocateFixed className="size-5" />
            </IconBtn>
          </div>
        </div>

        <div>
          <Label>وش يهمك أكثر؟</Label>
          <div role="radiogroup" aria-label="وش يهمك أكثر؟" className="grid grid-cols-3 gap-2">
            {PRIORITIES.map(({ id, label, Icon }) => {
              const on = draft.priority === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => patchDraft({ priority: id })}
                  className={cn(
                    "flex h-12 items-center justify-center gap-1.5 rounded-[16px] border-2 text-sm font-bold",
                    on ? "border-primary bg-lime-light" : "border-card-border bg-card font-medium",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      <StickyFooter>
        <Btn
          disabled={!ready || !catalog || busy}
          onClick={review}
        >
          <Sparkles className="size-5" aria-hidden /> {busy ? "نفهم طلبك…" : "راجع طلبي"}
        </Btn>
      </StickyFooter>

      <Sheet
        open={askLocation}
        onOpenChange={setAskLocation}
        title="نبي موقعك إذا تسمح، عشان نشوف أقرب المتاجر لك"
        description="نستخدمه لهالمشوار بس، وما نحفظه."
      >
        <div className="space-y-3">
          <Btn
            onClick={locate}
          >
            اسمح بالموقع
          </Btn>
          <Btn
            variant="secondary"
            onClick={() => {
              setAskLocation(false);
              setTimeout(() => startRef.current?.focus(), 50);
            }}
          >
            اكتب الحي بنفسك
          </Btn>
        </div>
      </Sheet>
    </main>
  );
}
