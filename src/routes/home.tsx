import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Gift, Hourglass, Plus, RefreshCw, Send, ShoppingCart, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Card, Chip, DemoBadge, IconBtn } from "@/components/app/ui";
import { dur, sar, stopsWord } from "@/lib/format";
import { seo } from "@/lib/seo";
import { EXAMPLE_TEXT, useApp } from "@/state/app-store";

export const Route = createFileRoute("/home")({
  head: () => seo("الرئيسية", "اكتب مشوارك اليوم، وشوف آخر رحلاتك وعروض هالأسبوع القريبة منك."),
  component: HomeScreen,
});

const OFFERS = [
  { id: "milk", Icon: ShoppingCart, title: "حليب ٢ لتر", sub: "سوبرماركت الحي · ٩٫٥ بدل ١١ ر.س", add: "حليب" },
  { id: "roses", Icon: Gift, title: "بوكيه ورد", sub: "هدايا الورد · خصم ١٥٪", add: "بوكيه ورد" },
];

function HomeScreen() {
  const app = useApp();
  const navigate = useNavigate();
  const [added, setAdded] = useState<string[]>([]);
  const last = app.trips[0];

  const repeat = () => {
    app.patchDraft({ text: EXAMPLE_TEXT, start: app.draft.start || `البيت · ${app.home}` });
    app.understand(EXAMPLE_TEXT);
    navigate({ to: "/review" });
  };

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <h1 className="text-[26px] font-bold">هلا {app.name}</h1>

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

      {app.reminder && (
        <section className="rounded-[24px] bg-lime-light p-4" aria-label="تذكير">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-card">
              <Hourglass className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-muted-foreground">تذكير</div>
              <h2 className="text-[17px] font-bold leading-snug">
                أجّلت {app.reminder.label} من رحلة {app.reminder.date}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">ما كفّى الوقت، تبي تضيفه لمشوار اليوم؟</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground"
              onClick={() => {
                if (app.reminder) app.addToDraft(app.reminder.text);
                app.setReminder(null);
                toast("أضفناه لمشوارك الجاي");
              }}
            >
              أضفه لمشوارك
            </button>
            <button type="button" className="h-11 px-4 text-sm font-bold" onClick={() => app.setReminder(null)}>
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
            <div className="text-xs text-muted-foreground">آخر رحلة · {last.date}</div>
            <div className="truncate text-[17px] font-bold">{last.cats}</div>
            <div className="text-xs text-muted-foreground">
              {stopsWord(last.stops)} · {sar(last.cost)} · {dur(last.minutes)}
            </div>
          </div>
          <Chip onClick={repeat}>كرّرها</Chip>
        </Card>
      )}

      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold">عروض هالأسبوع قريبة منك</h2>
            <p className="text-xs text-muted-foreground">آخر تحديث: اليوم ٩ ص</p>
          </div>
          <DemoBadge>تجريبية</DemoBadge>
        </div>
        <ul className="mt-2 divide-y divide-card-border">
          {OFFERS.map(({ id, Icon, title, sub, add }) => {
            const done = added.includes(id);
            return (
              <li key={id} className="flex items-center gap-3 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-soft">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{title}</div>
                  <div className="text-xs text-muted-foreground">{sub}</div>
                </div>
                <IconBtn
                  label={done ? `${title} مضاف لمشوارك` : `أضف ${title} لمشوارك الجاي`}
                  disabled={done}
                  className={done ? "border-lime bg-lime-light" : undefined}
                  onClick={() => {
                    app.addToDraft(add);
                    setAdded((list) => [...list, id]);
                    toast("أضفناه لمشوارك الجاي");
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
