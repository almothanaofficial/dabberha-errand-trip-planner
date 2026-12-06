// Shared trip rules: categories, parsing, the demo price database. Pure functions: screens fetch rows and display results.
// Choosing real places and their order lives in route-plan.ts.

export type Cat =
  | "supermarket"
  | "gift"
  | "coffee"
  | "pharmacy"
  | "bakery"
  | "clothes"
  | "perfume"
  | "electronics"
  | "restaurant"
  | "watches"
  | "entertainment"
  | "other";
export type Priority = "fast" | "cheap" | "balanced";

export interface Item {
  id: string;
  cat: Cat;
  label: string;
  productId: string | null;
  /** a shop or brand the user named, e.g. بنده */
  brand?: string | null;
  /** a price the user wrote for this item, in SAR */
  maxPrice?: number | null;
  /** a place, mall or city the user wants to go to */
  placeHint?: string | null;
  /** what to type into Maps to find shops that sell this, e.g. دونات، ملابس رجالية */
  search?: string | null;
}

export interface StoreRow {
  id: string;
  name: string;
  chain: string | null;
  category: string;
  place_id: string | null;
  lat: number;
  lng: number;
  price_level: number;
}
export interface ProductRow {
  id: string;
  name_ar: string;
  aliases: string[];
  unit: string | null;
}
export interface PriceRow {
  store_id: string;
  product_id: string;
  price_sar: number;
  updated_at: string;
}
export interface OfferRow {
  id: string;
  store_id: string;
  product_id: string | null;
  title_ar: string;
  discount_pct: number | null;
  offer_price_sar: number | null;
  valid_from: string;
  valid_to: string;
}
export interface Catalog {
  stores: StoreRow[];
  products: ProductRow[];
  prices: PriceRow[];
  offers: OfferRow[];
}
export interface LatLng {
  lat: number;
  lng: number;
}

export const CATS: Record<Cat, { short: string; group: string; the: string }> = {
  gift: { short: "هدايا", group: "محل هدايا", the: "الهدية" },
  coffee: { short: "كوفي", group: "كوفي", the: "الكوفي" },
  supermarket: { short: "مقاضي", group: "سوبرماركت", the: "المقاضي" },
  pharmacy: { short: "صيدلية", group: "صيدلية", the: "الصيدلية" },
  bakery: { short: "مخبز", group: "مخبز", the: "المخبز" },
  clothes: { short: "ملابس", group: "محل ملابس", the: "الملابس" },
  perfume: { short: "عطور", group: "محل عطور", the: "العطر" },
  electronics: { short: "إلكترونيات", group: "محل إلكترونيات", the: "الإلكترونيات" },
  restaurant: { short: "مطعم", group: "مطعم", the: "المطعم" },
  watches: { short: "ساعات", group: "محل ساعات", the: "الساعة" },
  entertainment: { short: "ترفيه", group: "ترفيه", the: "الترفيه" },
  other: { short: "محل", group: "محل ثاني", the: "الغرض" },
};

/** Groceries last so they stay cold. */
export const CAT_ORDER: Cat[] = [
  "gift", "clothes", "perfume", "watches", "electronics", "pharmacy", "other", "entertainment", "restaurant", "coffee", "bakery", "supermarket",
];
export const isCat = (v: string): v is Cat => v in CATS;
export const asCat = (v: string): Cat => (isCat(v) ? v : "other");

let seq = 0;
export const uid = (prefix: string) => `${prefix}-${++seq}`;

export const todayISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Arabic text folded for matching: no diacritics, unified alef/ta-marbuta/ya. */
export const normalize = (s: string) =>
  s
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

const words = (text: string) =>
  normalize(text)
    .split(/[^\u0621-\u064A]+/)
    .filter(Boolean)
    .flatMap((w) => [w, w.replace(/^(وال|بال|لل|ال|و)/, "")]);

/** Products named in the text, by name or alias. */
export function matchProducts(text: string, products: ProductRow[]): ProductRow[] {
  const folded = ` ${normalize(text)} `;
  const tokens = new Set(words(text));
  return products.filter((p) =>
    [p.name_ar, ...p.aliases].some((name) => {
      const n = normalize(name);
      return n.includes(" ") ? folded.includes(n) : tokens.has(n);
    }),
  );
}

/** What the AI returns for one group of errands. */
export interface AiGroup {
  category: string;
  label: string;
  items: string[];
  brand: string | null;
  max_price: number | null;
  place_hint: string | null;
  /** a short Maps search phrase for what the items are sold as */
  search?: string | null;
}

/** Everything read from the request text. */
export interface Understood {
  groups: AiGroup[];
  /** the whole trip's budget in SAR, when the text states one */
  budget_sar: number | null;
  /** the time the person has, in minutes, when the text states one */
  time_min: number | null;
  /** a time word (ساعة، ساعتين…) that may be a duration or a thing to buy; it is kept as an item until the user says */
  unclear_time: { word: string; minutes: number } | null;
  /** the person said they have no budget limit */
  budget_open: boolean;
  /** the person said they have no time limit */
  time_open: boolean;
}

const ACTIVITY_WORDS = /بلياردو|سنوكر|بولي?ن[جق]/;

/** Turns the understood groups into items; every item the user wrote is kept. */
export function itemsFromGroups(groups: AiGroup[], products: ProductRow[]): { items: Item[]; marketOpen: boolean } {
  const items: Item[] = [];
  let marketOpen = false;
  for (const g of groups) {
    const names = g.items.map((n) => n.trim()).filter(Boolean);
    // An activity is always "ترفيه", even when it came back as a shop of no kind.
    const cat = asCat(g.category) === "other" && [g.label, ...names].some((n) => ACTIVITY_WORDS.test(n)) ? "entertainment" : asCat(g.category);
    if (cat === "supermarket") marketOpen = true;
    if (names.length === 0 && cat !== "supermarket" && g.label.trim()) names.push(g.label.trim());
    for (const name of names) {
      const product = cat === "supermarket" ? matchProducts(name, products)[0] : undefined;
      const label = product?.name_ar ?? name;
      if (items.some((i) => i.cat === cat && i.label === label && (i.brand ?? null) === g.brand)) continue;
      items.push({
        id: uid(cat), cat, label, productId: product?.id ?? null,
        brand: g.brand?.trim() || null, maxPrice: g.max_price && g.max_price > 0 ? g.max_price : null, placeHint: g.place_hint?.trim() || null,
        search: g.search?.trim() || null,
      });
    }
  }
  return { items, marketOpen };
}

const LOCAL_RULES: [RegExp, Cat, string][] = [
  [/هدي[ةه]|هدايا/, "gift", "هدية"],
  [/ورد|بوكيه/, "gift", "بوكيه ورد"],
  [/عطر|عطور|بخور/, "perfume", "عطر"],
  [/ساع[ةه]\s+(يد|ذكي[ةه]|هدي[ةه])|(أشتري|اشتري)\s+ساع[ةه]/, "watches", "ساعة"],
  [/ملابس|ثوب|فستان|عباي|جزم|حذاء|قميص/, "clothes", "ملابس"],
  [/جوال|شاحن|سماع|لابتوب|كيبل/, "electronics", "إلكترونيات"],
  [/صيدلي|دوا|بنادول/, "pharmacy", "أغراض الصيدلية"],
  [/مطعم|غدا|عشا|فطور|برجر|بيتزا|شاورما/, "restaurant", "أكل"],
  [/كوفي|قهو[ةه](?!\s*(عربي|سعودي))/, "coffee", "قهوة"],
  [/بلياردو|سنوكر/, "entertainment", "بلياردو"],
  [/بولي?ن[جق]/, "entertainment", "بولينج"],
  [/دونات/, "bakery", "دونات"],
  [/كرواسون/, "bakery", "كرواسون"],
  [/كيك/, "bakery", "كيك"],
  [/مخبز|معجنات/, "bakery", "مخبوزات"],
];

/** Simple local reading of the text, used when the AI is unavailable and for items added by hand. */
export function parseErrands(text: string, products: ProductRow[]): { items: Item[]; marketOpen: boolean } {
  const items: Item[] = [];
  const add = (cat: Cat, label: string, productId: string | null = null) =>
    items.push({ id: uid(cat), cat, label, productId });

  for (const [pattern, cat, label] of LOCAL_RULES) {
    if (pattern.test(text)) add(cat, cat === "gift" && label === "هدية" && /[لا]أمي|لامي/.test(text) ? "هدية لأمي" : label);
  }
  for (const p of matchProducts(text, products)) add("supermarket", p.name_ar, p.id);

  const marketOpen = items.some((i) => i.cat === "supermarket") || /مقاضي|سوبرماركت|بقال/.test(text);
  // Anything we could not place is kept as its own errand, never dropped.
  if (items.length === 0 && !marketOpen && text.trim()) add("other", text.trim().slice(0, 40));
  return { items, marketOpen };
}

/** Budget and time written plainly in the text; used only when the AI is unavailable. */
export function localAmounts(text: string): { budget: number | null; time: number | null; budgetOpen: boolean; timeOpen: boolean } {
  const t = normalize(text).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const budget = /ميزاني\S*\s+(\d{1,6})/.exec(t)?.[1] ?? /(\d{1,6})\s*ريال/.exec(t)?.[1];
  const hours = /(?:عندي|خلال|معي)\s+(\d{1,2})\s+ساع/.exec(t)?.[1];
  const time = hours
    ? Number(hours) * 60
    : /(?:عندي|خلال|معي)\s+(نص|نصف)\s+ساع/.test(t)
      ? 30
      : /(?:عندي|خلال|معي)\s+ساعتين/.test(t)
        ? 120
        : /(?:عندي|خلال|معي)\s+ساعه/.test(t)
          ? 60
          : null;
  const open = "(?:مفتوح\\S*|عادي|ما حددت\\S*|مو محدد\\S*)";
  const budgetOpen = !budget && new RegExp(`بدون ميزاني|ما حددت\\S* (ال)?ميزاني|(ال)?ميزاني\\S* ${open}`).test(t);
  const timeOpen = time === null && new RegExp(`بدون وقت|ما حددت\\S* (ال)?وقت|(ال)?وقت\\S* ${open}`).test(t);
  return { budget: budget ? Number(budget) : null, time, budgetOpen, timeOpen };
}

/** Items that go to the same kind of place (and the same named shop or area) are one stop to find. */
export interface Group {
  key: string;
  cat: Cat;
  labels: string[];
  productIds: (string | null)[];
  brand: string | null;
  maxPrice: number | null;
  placeHint: string | null;
  search?: string | null;
}

/** Groups in the order the user wrote them. */
export function groupItems(items: Item[]): Group[] {
  const groups: Group[] = [];
  for (const i of items) {
    const brand = i.brand ?? null;
    const placeHint = i.placeHint ?? null;
    const key = `${i.cat}|${brand ?? ""}|${placeHint ?? ""}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, cat: i.cat, labels: [], productIds: [], brand, maxPrice: null, placeHint, search: i.search ?? null };
      groups.push(g);
    }
    g.labels.push(i.label);
    g.productIds.push(i.productId);
    if (i.maxPrice != null) g.maxPrice = (g.maxPrice ?? 0) + i.maxPrice;
  }
  return groups;
}

export const isOfferValid = (o: OfferRow, today: string) => o.valid_from <= today && today <= o.valid_to;

const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Basket {
  total: number;
  /** true when at least one item used an average instead of this store's price */
  approx: boolean;
  offerApplied: boolean;
}

/**
 * Price of the user's items at one store.
 * Missing items use the category average; offers count only while valid.
 */
export function basketPrice(store: StoreRow, items: Pick<Item, "productId">[], catalog: Catalog, today: string): Basket {
  const peers = new Set(catalog.stores.filter((s) => s.category === store.category).map((s) => s.id));
  const peerPrices = catalog.prices.filter((p) => peers.has(p.store_id));
  const offers = catalog.offers.filter((o) => o.store_id === store.id && isOfferValid(o, today));
  let total = 0;
  let approx = false;
  let offerApplied = false;

  for (const item of items) {
    const own = item.productId
      ? catalog.prices.find((p) => p.store_id === store.id && p.product_id === item.productId)
      : undefined;
    if (!own) {
      const same = item.productId ? peerPrices.filter((p) => p.product_id === item.productId) : [];
      total += avg((same.length ? same : peerPrices).map((p) => p.price_sar));
      approx = true;
      continue;
    }
    let price = own.price_sar;
    for (const o of offers.filter((x) => x.product_id === item.productId)) {
      const offered = o.offer_price_sar ?? price * (1 - (o.discount_pct ?? 0) / 100);
      if (offered < price) {
        price = offered;
        offerApplied = true;
      }
    }
    total += price;
  }
  for (const o of offers.filter((x) => x.product_id === null && x.discount_pct)) {
    total *= 1 - (o.discount_pct ?? 0) / 100;
    offerApplied = true;
  }
  return { total: round2(total), approx, offerApplied };
}

export function distanceKm(a: LatLng, b: LatLng) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const availableMinutes = (hours: number, minutes: number) =>
  Math.max(0, hours) * 60 + Math.max(0, minutes);

export interface PlanCheck {
  /** no budget limit: nothing to warn about and nothing left to show */
  openBudget: boolean;
  /** no time limit */
  openTime: boolean;
  remainingBudget: number;
  remainingMin: number;
  overBudget: boolean;
  overTime: boolean;
}

/**
 * Compares the plan with what the user has. Only ever used to warn, never to block.
 * A budget or time of 0 means the user left it open: no warning and nothing remaining.
 */
export function checkPlan(cost: number, minutes: number, budget: number, available: number): PlanCheck {
  const openBudget = budget <= 0;
  const openTime = available <= 0;
  return {
    openBudget,
    openTime,
    remainingBudget: openBudget ? 0 : round2(budget - cost),
    remainingMin: openTime ? 0 : available - minutes,
    overBudget: !openBudget && cost > budget,
    overTime: !openTime && minutes > available,
  };
}

/** The request can be reviewed once it has text, a start point and some time (or an open time). */
export const canReview = (d: { text: string; start: string; hours: number; minutes: number; timeOpen?: boolean }) =>
  d.text.trim().length > 0 && d.start.trim().length > 0 && (d.timeOpen === true || availableMinutes(d.hours, d.minutes) > 0);

/** Valid offers from stores within the radius. */
export function nearbyOffers(catalog: Catalog, origin: LatLng, radiusKm: number, today: string) {
  return catalog.offers
    .filter((o) => isOfferValid(o, today))
    .flatMap((o) => {
      const store = catalog.stores.find((s) => s.id === o.store_id);
      if (!store || distanceKm(origin, store) > radiusKm) return [];
      const product = o.product_id ? catalog.products.find((p) => p.id === o.product_id) : undefined;
      const price = product
        ? catalog.prices.find((p) => p.store_id === store.id && p.product_id === product.id)?.price_sar
        : undefined;
      return [{ offer: o, store, product: product ?? null, price: price ?? null }];
    });
}
