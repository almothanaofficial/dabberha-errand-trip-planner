// Trip planning rules over the demo price database. Pure functions: screens fetch rows and display results.

export type Cat = "gift" | "coffee" | "supermarket" | "pharmacy" | "bakery";
export type Priority = "fast" | "cheap" | "balanced";

export interface Item {
  id: string;
  cat: Cat;
  label: string;
  productId: string | null;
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
};

/** Groceries last so they stay cold. */
export const CAT_ORDER: Cat[] = ["gift", "coffee", "pharmacy", "bakery", "supermarket"];
export const isCat = (v: string): v is Cat => v in CATS;
export const asCat = (v: string): Cat => (isCat(v) ? v : "supermarket");

/** Centre of the demo area (حي النرجس), used when no location is known. */
export const DEMO_CENTER: LatLng = { lat: 24.833, lng: 46.68 };

const VISIT_MIN: Record<Cat, number> = { gift: 20, coffee: 15, supermarket: 25, pharmacy: 10, bakery: 10 };
/** Typical spend per price level for store types that have no product prices. */
const TYPICAL_SPEND: Record<Cat, number> = { gift: 40, coffee: 12, supermarket: 0, pharmacy: 25, bakery: 12 };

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

/** Turns free text into shopping items grouped by store type. */
export function parseErrands(text: string, products: ProductRow[]): { items: Item[]; marketOpen: boolean } {
  const items: Item[] = [];
  const add = (cat: Cat, label: string, productId: string | null = null) =>
    items.push({ id: uid(cat), cat, label, productId });

  if (/هدي[ةه]|هدايا/.test(text)) add("gift", /[لا]أمي|لامي/.test(text) ? "هدية لأمي" : "هدية");
  if (/ورد|بوكيه/.test(text)) add("gift", "بوكيه ورد");
  if (/كوفي|قهو[ةه](?!\s*(عربي|سعودي))/.test(text)) add("coffee", "قهوة");
  if (/صيدلي|دوا|بنادول/.test(text)) add("pharmacy", "أغراض الصيدلية");
  if (/مخبز|كرواسون|معجنات|كيك/.test(text)) add("bakery", "مخبوزات");
  for (const p of matchProducts(text, products)) add("supermarket", p.name_ar, p.id);

  const marketOpen = items.some((i) => i.cat === "supermarket") || /مقاضي|سوبرماركت|بقال/.test(text);
  // Anything we could not place is a grocery item priced at the category average.
  if (items.length === 0 && !marketOpen && text.trim()) add("supermarket", text.trim().slice(0, 40));
  return { items, marketOpen: marketOpen || items.some((i) => i.cat === "supermarket") };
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

/** Rough spend for store types without product prices, lowered by a valid store-wide offer. */
export function typicalSpend(store: StoreRow, catalog: Catalog, today: string): Basket {
  let total = TYPICAL_SPEND[asCat(store.category)] * store.price_level;
  let offerApplied = false;
  for (const o of catalog.offers) {
    if (o.store_id === store.id && o.product_id === null && o.discount_pct && isOfferValid(o, today)) {
      total *= 1 - o.discount_pct / 100;
      offerApplied = true;
    }
  }
  return { total: round2(total), approx: true, offerApplied };
}

export function distanceKm(a: LatLng, b: LatLng) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Stores of one type within the radius; all of that type when none are that close. */
export function candidates(cat: Cat, origin: LatLng, radiusKm: number, catalog: Catalog): StoreRow[] {
  const all = catalog.stores.filter((s) => s.category === cat);
  const near = all.filter((s) => distanceKm(origin, s) <= radiusKm);
  return near.length ? near : all;
}

export interface Quote extends Basket {
  store: StoreRow;
  visit: number;
  drive: number;
  km: number;
}

export function quote(store: StoreRow, items: Pick<Item, "productId">[], from: LatLng, catalog: Catalog, today: string): Quote {
  const cat = asCat(store.category);
  const basket = cat === "supermarket" ? basketPrice(store, items, catalog, today) : typicalSpend(store, catalog, today);
  const km = distanceKm(from, store) * 1.4; // road factor
  return { ...basket, store, visit: VISIT_MIN[cat], drive: Math.max(3, Math.round(km * 2.4)), km: round2(km) };
}

export function chooseStore(quotes: Quote[], priority: Priority, favPlaceIds: string[]): Quote | undefined {
  const time = (q: Quote) => q.visit + q.drive;
  if (priority === "cheap") return [...quotes].sort((a, b) => a.total - b.total || time(a) - time(b))[0];
  if (priority === "fast") return [...quotes].sort((a, b) => time(a) - time(b) || a.total - b.total)[0];
  const minCost = Math.max(1, Math.min(...quotes.map((q) => q.total)));
  const minTime = Math.max(1, Math.min(...quotes.map(time)));
  const score = (q: Quote) =>
    q.total / minCost + time(q) / minTime - (q.store.place_id && favPlaceIds.includes(q.store.place_id) ? 0.15 : 0);
  return [...quotes].sort((a, b) => score(a) - score(b))[0];
}

/** "الأرخص لطلبك" only when no candidate store has a lower basket after offers. */
export const isCheapest = (chosen: Quote, all: Quote[]) => all.every((q) => chosen.total <= q.total);

export interface PlannedStop {
  category: Cat;
  place_id: string | null;
  name: string;
  lat: number;
  lng: number;
  price_level: number;
  est_cost_sar: number;
  is_approx: boolean;
  visit_min: number;
  drive_min: number;
  km: number;
  why: string;
}

export function whyLine(chosen: Quote, all: Quote[], priority: Priority, isFav: boolean): string {
  const cat = asCat(chosen.store.category);
  const tail = cat === "supermarket" ? "، وآخر محطة عشان تبقى باردة." : ".";
  if (cat === "supermarket" && isCheapest(chosen, all)) {
    return `الأرخص لطلبك${chosen.offerApplied ? " بعد عرض هالأسبوع" : ""}${tail}`;
  }
  if (isFav) return `من محلاتك المفضلة، وعلى طريقك بدون لفّة زيادة${tail}`;
  if (chosen.offerApplied) return `عليه عرض هالأسبوع، وقريب من طريقك${tail}`;
  if (priority === "fast") return `أقرب خيار على طريقك${tail}`;
  if (priority === "cheap") return `أوفر خيار قريب منك${tail}`;
  return `قريب منك وسعره مناسب${tail}`;
}

export const toStop = (q: Quote, why: string): PlannedStop => ({
  category: asCat(q.store.category),
  place_id: q.store.place_id,
  name: q.store.name,
  lat: q.store.lat,
  lng: q.store.lng,
  price_level: q.store.price_level,
  est_cost_sar: q.total,
  is_approx: q.approx,
  visit_min: q.visit,
  drive_min: q.drive,
  km: q.km,
  why,
});

/** One stop per store type, each chosen from the stores near the starting point. */
export function buildPlan(input: {
  items: Item[];
  priority: Priority;
  origin: LatLng;
  radiusKm: number;
  catalog: Catalog;
  favPlaceIds: string[];
  today: string;
}): PlannedStop[] {
  const stops: PlannedStop[] = [];
  let from = input.origin;
  for (const cat of CAT_ORDER) {
    const items = input.items.filter((i) => i.cat === cat);
    if (items.length === 0) continue;
    const here = from;
    const quotes = candidates(cat, input.origin, input.radiusKm, input.catalog).map((s) =>
      quote(s, items, here, input.catalog, input.today),
    );
    const chosen = chooseStore(quotes, input.priority, input.favPlaceIds);
    if (!chosen) continue;
    const isFav = !!chosen.store.place_id && input.favPlaceIds.includes(chosen.store.place_id);
    stops.push(toStop(chosen, whyLine(chosen, quotes, input.priority, isFav)));
    from = chosen.store;
  }
  return stops;
}

export const availableMinutes = (hours: number, minutes: number) =>
  Math.max(0, hours) * 60 + Math.max(0, minutes);

export interface PlanCheck {
  cost: number;
  minutes: number;
  remainingBudget: number;
  remainingMin: number;
  overBudget: boolean;
  overTime: boolean;
}

export function checkPlan(
  stops: { est_cost_sar: number; visit_min: number; drive_min: number }[],
  budget: number,
  available: number,
): PlanCheck {
  const cost = round2(stops.reduce((t, s) => t + s.est_cost_sar, 0));
  const minutes = stops.reduce((t, s) => t + s.visit_min + s.drive_min, 0);
  return {
    cost,
    minutes,
    remainingBudget: round2(budget - cost),
    remainingMin: available - minutes,
    overBudget: cost > budget,
    overTime: minutes > available,
  };
}

/** The request can be reviewed once it has text, a start point and some time. */
export const canReview = (d: { text: string; start: string; hours: number; minutes: number }) =>
  d.text.trim().length > 0 && d.start.trim().length > 0 && availableMinutes(d.hours, d.minutes) > 0;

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
