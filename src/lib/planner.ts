// Mock trip planning: demo stores and simple rules. Real logic replaces this later.

export type Cat = "gift" | "coffee" | "market" | "pharmacy" | "other";
export type Priority = "fast" | "cheap" | "balanced";

export interface Item {
  id: string;
  cat: Cat;
  label: string;
}

export interface Store {
  id: string;
  cat: Cat;
  name: string;
  price: number;
  /** minutes spent inside */
  visit: number;
  /** minutes driving to it */
  drive: number;
  why: string;
  /** the balanced choice for its category */
  pick?: boolean;
}

export interface Stop extends Store {
  stopId: string;
  label: string;
}

export const CATS: Record<Cat, { short: string; group: string; the: string }> = {
  gift: { short: "هدايا", group: "محل هدايا", the: "الهدية" },
  coffee: { short: "كوفي", group: "كوفي", the: "الكوفي" },
  market: { short: "مقاضي", group: "سوبرماركت", the: "المقاضي" },
  pharmacy: { short: "صيدلية", group: "صيدلية", the: "الصيدلية" },
  other: { short: "أغراض", group: "أغراض ثانية", the: "الغرض" },
};

export const CAT_ORDER: Cat[] = ["gift", "coffee", "pharmacy", "other", "market"];

export const STORES: Store[] = [
  { id: "g1", cat: "gift", name: "متجر هدايا", price: 80, visit: 20, drive: 7, pick: true, why: "أقرب متجر هدايا لنقطة انطلاقك، وضمن ميزانيتك." },
  { id: "g2", cat: "gift", name: "هدايا الورد", price: 95, visit: 20, drive: 8, why: "من محلاتك المفضلة، وعليه خصم هالأسبوع." },
  { id: "g3", cat: "gift", name: "سوق الهدايا", price: 60, visit: 22, drive: 12, why: "أرخص خيار للهدايا، بس أبعد شوي." },
  { id: "c1", cat: "coffee", name: "كوفي على الطريق", price: 25, visit: 25, drive: 6, pick: true, why: "من محلاتك المفضلة، وعلى طريقك بدون لفّة زيادة." },
  { id: "c2", cat: "coffee", name: "قهوة الحي", price: 22, visit: 25, drive: 10, why: "أرخص كوفي قريب منك." },
  { id: "c3", cat: "coffee", name: "كوفي المحطة", price: 28, visit: 20, drive: 5, why: "أسرع كوفي على طريقك." },
  { id: "m1", cat: "market", name: "سوبرماركت الحي", price: 35, visit: 30, drive: 7, pick: true, why: "أرخص محل لمقاضيك بعد عرض هالأسبوع، وآخر محطة عشان تبقى باردة." },
  { id: "m2", cat: "market", name: "بنده", price: 39, visit: 20, drive: 5, why: "أقرب سوبرماركت لطريقك، وآخر محطة عشان تبقى باردة." },
  { id: "m3", cat: "market", name: "أسواق النرجس", price: 33, visit: 30, drive: 12, why: "أرخص سلة مقاضي، وآخر محطة عشان تبقى باردة." },
  { id: "p1", cat: "pharmacy", name: "صيدلية الحي", price: 45, visit: 10, drive: 5, pick: true, why: "أقرب صيدلية على طريقك." },
  { id: "p2", cat: "pharmacy", name: "صيدلية النرجس", price: 40, visit: 10, drive: 9, why: "أرخص صيدلية قريبة منك." },
  { id: "o1", cat: "other", name: "محل قريب", price: 30, visit: 15, drive: 6, pick: true, why: "أقرب محل يوفّر طلبك." },
];

export const storesFor = (cat: Cat) => STORES.filter((s) => s.cat === cat);

export const MARKET_WORDS = ["حليب", "بيض", "خبز", "رز", "ماء", "لبن", "جبن", "سكر", "دجاج", "زيت", "شاي", "تمر", "خضار", "فواكه"];

let seq = 0;
export const uid = (prefix: string) => `${prefix}-${++seq}`;

/** Turns free text into shopping items grouped by store type. */
export function parseErrands(text: string): { items: Item[]; marketOpen: boolean } {
  const items: Item[] = [];
  const add = (cat: Cat, label: string) => items.push({ id: uid(cat), cat, label });

  if (/هدي[ةه]|هدايا/.test(text)) add("gift", /[لا]أمي|لامي/.test(text) ? "هدية لأمي" : "هدية");
  if (/ورد|بوكيه/.test(text)) add("gift", "بوكيه ورد");
  if (/كوفي|قهو[ةه]/.test(text)) add("coffee", "قهوة");
  if (/صيدلي|دوا|بنادول/.test(text)) add("pharmacy", "أغراض الصيدلية");
  for (const word of MARKET_WORDS) if (text.includes(word)) add("market", word);

  const marketOpen = items.some((i) => i.cat === "market") || /مقاضي|سوبرماركت|بقال/.test(text);
  if (items.length === 0 && !marketOpen && text.trim()) add("other", text.trim().slice(0, 40));
  return { items, marketOpen };
}

export function pickStore(cat: Cat, priority: Priority): Store | undefined {
  const list = storesFor(cat);
  if (priority === "cheap") return [...list].sort((a, b) => a.price - b.price)[0];
  if (priority === "fast") return [...list].sort((a, b) => a.visit + a.drive - (b.visit + b.drive))[0];
  return list.find((s) => s.pick) ?? list[0];
}

const marketWhy = (labels: string[]) =>
  `أرخص محل ${labels.map((l, i) => (i === 0 ? "لل" : "وال") + l).join(" ")} بعد عرض هالأسبوع، وآخر محطة عشان تبقى باردة.`;

/** One stop per store type, groceries last so they stay cold. */
export function buildPlan(items: Item[], priority: Priority): Stop[] {
  const stops: Stop[] = [];
  for (const cat of CAT_ORDER) {
    const labels = items.filter((i) => i.cat === cat).map((i) => i.label);
    const store = pickStore(cat, priority);
    if (labels.length === 0 || !store) continue;
    stops.push({
      ...store,
      stopId: uid("stop"),
      label: labels.join(cat === "market" ? " و" : "، "),
      why: store.id === "m1" && labels.length <= 3 ? marketWhy(labels) : store.why,
    });
  }
  return stops;
}

export const availableMinutes = (hours: number, minutes: number) =>
  Math.max(0, hours) * 60 + Math.max(0, minutes);

export interface PlanCheck {
  cost: number;
  minutes: number;
  km: number;
  remainingBudget: number;
  remainingMin: number;
  overBudget: boolean;
  overTime: boolean;
}

export function checkPlan(stops: Stop[], budget: number, available: number): PlanCheck {
  const cost = stops.reduce((t, s) => t + s.price, 0);
  const minutes = stops.reduce((t, s) => t + s.visit + s.drive, 0);
  const km = Math.round(stops.reduce((t, s) => t + s.drive, 0) * 0.8);
  return {
    cost,
    minutes,
    km,
    remainingBudget: budget - cost,
    remainingMin: available - minutes,
    overBudget: cost > budget,
    overTime: minutes > available,
  };
}

/** The request can be reviewed once it has text, a start point and some time. */
export const canReview = (d: { text: string; start: string; hours: number; minutes: number }) =>
  d.text.trim().length > 0 && d.start.trim().length > 0 && availableMinutes(d.hours, d.minutes) > 0;
