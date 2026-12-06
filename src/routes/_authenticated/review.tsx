import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Clock, MapPin, Pencil, Plus, Scale, Sparkles, Trash2, Wallet, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Btn, CatIcon, EmptyState, IconBtn, ScreenHeader, StickyFooter } from "@/components/app/ui";
import { durLong, sar, toAr } from "@/lib/format";
import { catalogQuery } from "@/lib/db";
import { CAT_ORDER, CATS, matchProducts, parseErrands, uid, type Cat, type Item } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/review")({
  head: () => seo("فهمنا طلبك", "راجع الأغراض اللي فهمناها من كلامك، وعدّلها قبل ما ندبّرها."),
  component: Review,
});

const PRIORITY_LABEL = { fast: "الأسرع", cheap: "الأوفر", balanced: "المتوازن" };
const SUGGESTIONS = ["حليب", "بيض", "خبز", "رز", "ماء"];
const inputClass =
  "h-12 min-w-0 flex-1 rounded-[18px] border-[1.5px] border-border bg-card px-4 text-base outline-hidden placeholder:text-muted-foreground focus:border-primary";

function Review() {
  const app = useApp();
  const { items, setItems, marketOpen, setMarketOpen, draft } = app;
  const navigate = useNavigate();
  const products = useQuery(catalogQuery).data?.products ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [marketText, setMarketText] = useState("");

  if (!draft.text.trim() && items.length === 0) {
    return <EmptyState text="ما كتبت مشاويرك للحين." to="/new" cta="اكتب مشاويرك" />;
  }

  const supermarket = items.filter((i) => i.cat === "supermarket");
  const showMarket = marketOpen || supermarket.length > 0;
  const needsMarketItems = showMarket && supermarket.length === 0;
  const others = CAT_ORDER.filter((c) => c !== "supermarket" && items.some((i) => i.cat === c));
  const ready = items.length > 0 && !needsMarketItems;

  const remove = (id: string) => setItems((list) => list.filter((i) => i.id !== id));
  const addMarket = (label: string) => {
    const clean = label.trim();
    if (!clean || supermarket.some((m) => m.label === clean || m.label === matchProducts(clean, products)[0]?.name_ar)) return;
    const product = matchProducts(clean, products)[0];
    setItems((list) => [
      ...list,
      { id: uid("supermarket"), cat: "supermarket", label: product?.name_ar ?? clean, productId: product?.id ?? null },
    ]);
    setMarketOpen(true);
  };
  // "ساعة" could be their time or a watch to buy: one tap settles it.
  const question = app.question && items.some((i) => i.cat === "watches") ? app.question : null;
  const answerTime = () => {
    if (!question) return;
    setItems((list) => list.filter((i) => i.cat !== "watches"));
    app.editField("time", { hours: toAr(Math.floor(question.minutes / 60)), minutes: toAr(question.minutes % 60) });
    app.setQuestion(null);
  };

  const saveEdit = () => {
    const clean = editText.trim();
    if (editing && clean) setItems((list) => list.map((i) => (i.id === editing ? { ...i, label: clean } : i)));
    setEditing(null);
  };
  const addNew = (e: FormEvent) => {
    e.preventDefault();
    const clean = newText.trim();
    if (!clean) return;
    const parsed = parseErrands(clean, products);
    const fresh: Item[] = parsed.items.length || parsed.marketOpen ? parsed.items : [{ id: uid("other"), cat: "other", label: clean, productId: null }];
    setItems((list) => [...list, ...fresh.filter((f) => !list.some((i) => i.cat === f.cat && i.label === f.label))]);
    if (parsed.marketOpen || fresh.some((f) => f.cat === "supermarket")) setMarketOpen(true);
    setNewText("");
    setAdding(false);
  };

  const groupTitle = (cat: Cat, extra?: string) => (
    <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
      <CatIcon cat={cat} />
      {CATS[cat].group}
      {extra && <span className="font-normal text-muted-foreground">· {extra}</span>}
    </h2>
  );

  return (
    <main className="flex min-h-dvh flex-col px-5">
      <ScreenHeader title="فهمنا طلبك" backTo="/new" />
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        هذي الأغراض اللي فهمناها من كلامك. عدّل أو احذف أو أضف قبل ما ندبّرها.
      </p>

      {question && (
        <section className="mt-4 rounded-[20px] bg-lime-light p-4" aria-label="سؤال سريع">
          <p className="text-[15px] font-bold leading-relaxed">«{question.word}» تقصد وقتك ولا تبي تشتري ساعة؟</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={answerTime} className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">
              وقتي
            </button>
            <button type="button" onClick={() => app.setQuestion(null)} className="h-11 rounded-full border-[1.5px] border-primary/25 bg-card px-5 text-sm font-bold">
              أبي أشتري ساعة
            </button>
          </div>
        </section>
      )}

      <div className="mt-5 space-y-5">
        {others.map((cat) => (
          <section key={cat}>
            {groupTitle(cat)}
            <ul className="space-y-2">
              {items
                .filter((i) => i.cat === cat)
                .map((item) => (
                  <li
                    key={item.id}
                    className="flex min-h-[60px] items-center gap-2 rounded-[20px] border-[1.5px] border-card-border bg-card px-3 py-2"
                  >
                    {editing === item.id ? (
                      <form
                        className="flex min-w-0 flex-1 gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveEdit();
                        }}
                      >
                        <input
                          autoFocus
                          aria-label="عدّل الغرض"
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          onBlur={saveEdit}
                          className={inputClass}
                        />
                      </form>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 truncate ps-1 text-base font-medium">
                          {item.label}
                          {item.brand ? ` من ${item.brand}` : ""}
                          {item.placeHint ? ` · ${item.placeHint}` : ""}
                          {item.maxPrice != null ? ` · بـ ${sar(item.maxPrice)}` : ""}
                        </span>
                        <IconBtn
                          label={`عدّل ${item.label}`}
                          onClick={() => {
                            setEditing(item.id);
                            setEditText(item.label);
                          }}
                        >
                          <Pencil className="size-4" />
                        </IconBtn>
                        <IconBtn label={`احذف ${item.label}`} onClick={() => remove(item.id)}>
                          <Trash2 className="size-4" />
                        </IconBtn>
                      </>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}

        {showMarket && (
          <section>
            {groupTitle("supermarket", "نقارن أسعارها بين المحلات")}
            {needsMarketItems ? (
              <div className="rounded-[24px] bg-lime-light p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[17px] font-bold">وش تبي من المقاضي؟</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">اكتب الأغراض عشان نقارن أسعارها بين المحلات</p>
                  </div>
                  <IconBtn label="احذف المقاضي" onClick={() => setMarketOpen(false)}>
                    <Trash2 className="size-4" />
                  </IconBtn>
                </div>
                <MarketInput value={marketText} onChange={setMarketText} onAdd={addMarket} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addMarket(s)}
                      className="h-11 rounded-full border-[1.5px] border-primary/25 bg-card px-4 text-sm font-medium"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] border-[1.5px] border-card-border bg-card p-3">
                <div className="flex items-center gap-2">
                  <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                    {supermarket.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-label={`احذف ${m.label}`}
                        onClick={() => remove(m.id)}
                        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-lime-light px-4 text-sm font-bold"
                      >
                        {m.label} <X className="size-3.5" aria-hidden />
                      </button>
                    ))}
                  </div>
                  <IconBtn
                    label="أضف غرض للمقاضي"
                    onClick={() => setEditing(editing === "supermarket" ? null : "supermarket")}
                  >
                    <Pencil className="size-4" />
                  </IconBtn>
                </div>
                {editing === "supermarket" && <MarketInput value={marketText} onChange={setMarketText} onAdd={addMarket} />}
              </div>
            )}
          </section>
        )}

        {adding ? (
          <form onSubmit={addNew} className="flex gap-2">
            <input
              autoFocus
              aria-label="غرض جديد"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="مثلًا: بنادول من الصيدلية"
              className={inputClass}
            />
            <button type="submit" className="h-12 shrink-0 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">
              أضف
            </button>
          </form>
        ) : (
          <Btn variant="secondary" className="h-12 text-[15px] font-medium" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden /> أضف غرض
          </Btn>
        )}

        <ul className="flex flex-wrap gap-2 pb-2" aria-label="ملخص طلبك">
          {[
            { Icon: Wallet, text: draft.budgetOpen ? "ميزانية مفتوحة" : sar(app.budget), auto: app.auto.budget },
            { Icon: Clock, text: draft.timeOpen ? "وقت مفتوح" : durLong(app.available), auto: app.auto.time },
            { Icon: MapPin, text: draft.start.replace(/^.*·\s*/, "") || "—", auto: false },
            { Icon: Scale, text: PRIORITY_LABEL[draft.priority], auto: false },
          ].map(({ Icon, text, auto }) => (
            <li
              key={text}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] px-3 text-xs font-medium",
                auto ? "border-lime bg-lime-light font-bold" : "border-card-border bg-card",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </div>

      <StickyFooter>
        <Btn disabled={!ready} onClick={() => navigate({ to: "/planning" })}>
          <Sparkles className="size-5" aria-hidden /> دبّرها لي
        </Btn>
      </StickyFooter>
    </main>
  );
}

function MarketInput({ value, onChange, onAdd }: { value: string; onChange: (v: string) => void; onAdd: (v: string) => void }) {
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        value.split(/[،,]|\sو/).forEach(onAdd);
        onChange("");
      }}
    >
      <input
        aria-label="أغراض المقاضي"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="مثلًا: حليب، بيض"
        className={inputClass}
      />
      <button type="submit" className="h-12 shrink-0 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">
        أضف
      </button>
    </form>
  );
}
