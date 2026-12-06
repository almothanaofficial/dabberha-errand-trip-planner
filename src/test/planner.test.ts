import { describe, expect, it } from "vitest";

import {
  basketPrice,
  canReview,
  checkPlan,
  nearbyOffers,
  parseErrands,
  groupItems,
  itemsFromGroups,
  localAmounts,
  type Catalog,
  type StoreRow,
} from "@/lib/planner";
import { openAt, pickNearby } from "@/lib/nearby";
import {
  buildOptions, candidates, hasOpenWithin, optimize, optionTag, reachTiers, roughMatrix, matrixNodes, searchQuery, shortlistAll, tripMapsUrl,
  activityFor, fitsActivity, shareSellers, stopMapsUrl,
  type NearPlace, type Place,
} from "@/lib/route-plan";

const store = (id: string, category: string, lat: number, price_level = 2): StoreRow => ({
  id, name: id, chain: null, category, place_id: id, lat, lng: 46.68, price_level,
});
const A = store("A", "supermarket", 24.833);
const B = store("B", "supermarket", 24.84);
const FAR = store("FAR", "supermarket", 25.5);
const GIFT = store("G", "gift", 24.834);
const price = (store_id: string, product_id: string, price_sar: number) => ({ store_id, product_id, price_sar, updated_at: "2026-12-06T09:00:00Z" });

const catalog: Catalog = {
  stores: [A, B, FAR, GIFT],
  products: [
    { id: "milk", name_ar: "حليب", aliases: [], unit: null },
    { id: "eggs", name_ar: "بيض", aliases: [], unit: null },
    { id: "rice", name_ar: "رز", aliases: ["أرز", "تمن"], unit: null },
  ],
  prices: [price("A", "milk", 11), price("A", "eggs", 12), price("B", "milk", 10), price("B", "eggs", 12), price("B", "rice", 40), price("FAR", "rice", 44)],
  offers: [
    { id: "o1", store_id: "A", product_id: "milk", title_ar: "حليب", discount_pct: null, offer_price_sar: 9.5, valid_from: "2026-12-04", valid_to: "2026-12-10" },
    { id: "o2", store_id: "B", product_id: "eggs", title_ar: "بيض", discount_pct: 50, offer_price_sar: null, valid_from: "2026-11-01", valid_to: "2026-11-30" },
  ],
};
const TODAY = "2026-12-06";
const origin = { lat: 24.833, lng: 46.68 };
const items = (text: string) => parseErrands(text, catalog.products).items;

describe("basket price", () => {
  it("sums the user's items at the store and matches products by alias", () => {
    const list = items("أبي حليب وبيض وتمن");
    expect(list.map((i) => i.label)).toEqual(["حليب", "بيض", "رز"]);
    expect(basketPrice(B, list, catalog, "2027-01-01")).toMatchObject({ total: 62, approx: false });
  });

  it("uses the category average for a missing item and marks the basket approximate", () => {
    // Store A has no rice: average of 40 and 44 = 42.
    expect(basketPrice(A, items("حليب ورز"), catalog, "2027-01-01")).toMatchObject({ total: 53, approx: true });
  });

  it("lowers the price by an offer only while it is valid", () => {
    expect(basketPrice(A, items("حليب"), catalog, TODAY)).toMatchObject({ total: 9.5, offerApplied: true });
    expect(basketPrice(A, items("حليب"), catalog, "2026-12-11")).toMatchObject({ total: 11, offerApplied: false });
    // Store B's egg offer ended in November.
    expect(basketPrice(B, items("بيض"), catalog, TODAY).total).toBe(12);
  });
});

describe("planning", () => {
  it("warns about budget and time without blocking", () => {
    expect(checkPlan(140, 65, 300, 120)).toMatchObject({ remainingBudget: 160, remainingMin: 55, overBudget: false, overTime: false });
    expect(checkPlan(340, 65, 300, 120)).toMatchObject({ remainingBudget: -40, overBudget: true });
    expect(checkPlan(140, 120, 300, 30).overTime).toBe(true);
  });

  it("opens the groceries group with no items when the user only says مقاضي", () => {
    const parsed = parseErrands("أبي مقاضي", catalog.products);
    expect(parsed.marketOpen).toBe(true);
    expect(parsed.items).toHaveLength(0);
  });

  it("allows review only with text, a start point and time above zero; minutes alone count", () => {
    expect(canReview({ text: "كوفي", start: "حي النرجس", hours: 0, minutes: 45 })).toBe(true);
    expect(canReview({ text: "كوفي", start: "حي النرجس", hours: 0, minutes: 0 })).toBe(false);
    expect(canReview({ text: "كوفي", start: " ", hours: 2, minutes: 0 })).toBe(false);
    expect(canReview({ text: "", start: "حي النرجس", hours: 2, minutes: 0 })).toBe(false);
  });

  it("lists only valid offers from stores within the radius", () => {
    expect(nearbyOffers(catalog, origin, 7, TODAY).map((o) => o.offer.id)).toEqual(["o1"]);
    expect(nearbyOffers(catalog, origin, 7, "2026-12-20")).toHaveLength(0);
  });

  it("keeps every item the user wrote, with its brand and written price", () => {
    const parsed = itemsFromGroups(
      [
        { category: "bakery", label: "دونات", items: ["دونات"], brand: null, max_price: null, place_hint: null },
        { category: "coffee", label: "قهوة", items: ["قهوة"], brand: "دنكن", max_price: 15, place_hint: null },
        { category: "perfume", label: "عطر", items: ["عطر"], brand: null, max_price: null, place_hint: null },
      ],
      catalog.products,
    );
    expect(parsed.items.map((i) => [i.cat, i.label])).toEqual([["bakery", "دونات"], ["coffee", "قهوة"], ["perfume", "عطر"]]);
    expect(parsed.items[1]).toMatchObject({ brand: "دنكن", maxPrice: 15 });
  });
});

describe("budget and time written in the text", () => {
  it("reads them plainly when the AI is unavailable, and never takes a watch to buy as time", () => {
    expect(localAmounts("أبي قهوة بميزانية ٤٠٠ وعندي نص ساعة")).toMatchObject({ budget: 400, time: 30, budgetOpen: false, timeOpen: false });
    expect(localAmounts("عندي ساعتين ومعي 150 ريال")).toMatchObject({ budget: 150, time: 120 });
    expect(localAmounts("أبي أشتري ساعة هدية لأبوي")).toMatchObject({ budget: null, time: null, budgetOpen: false, timeOpen: false });
    expect(items("أبي أشتري ساعة").map((i) => i.cat)).toEqual(["watches"]);
  });
});

describe("around the home", () => {
  const near = (id: string, cat: NearPlace["cat"], km: number, hours: NearPlace["hours"]): NearPlace => ({
    id, name: id, lat: 24.83, lng: 46.68, cat, rating: 4.2, reviews: 50, hours, km,
  });
  const sundayNoon = new Date(2026, 11, 6, 12, 0);

  it("knows whether a place is open from its weekly hours, including past midnight", () => {
    expect(openAt([[9 * 60, 17 * 60]], sundayNoon)).toBe(true);
    expect(openAt([[13 * 60, 17 * 60]], sundayNoon)).toBe(false);
    expect(openAt(null, sundayNoon)).toBeNull();
    // Saturday 22:00 until Sunday 02:00.
    expect(openAt([[6 * 1440 + 22 * 60, 7 * 1440 + 2 * 60]], new Date(2026, 11, 6, 1, 0))).toBe(true);
  });

  it("lists only open places, nearest first, taking turns between the kinds", () => {
    const always: NearPlace["hours"] = [[0, 7 * 1440]];
    const picked = pickNearby(
      [near("c1", "coffee", 0.2, always), near("c2", "coffee", 0.3, always), near("shut", "pharmacy", 0.1, [[13 * 60, 14 * 60]]), near("m1", "supermarket", 0.9, always)],
      sundayNoon,
      3,
    );
    expect(picked.map((p) => p.id)).toEqual(["c1", "m1", "c2"]);
  });
});

describe("real places", () => {
  const place = (id: string, lat: number, extra: Partial<Place> = {}): Place => ({
    id, name: id, lat, lng: 46.68, rating: 4.4, reviews: 200, priceLevel: 2, openNow: true, ...extra,
  });
  const plan = (text: string, found: Record<string, Place[]>) => {
    const groups = groupItems(items(text));
    const options = Object.fromEntries(groups.map((g) => [g.key, buildOptions(g, found[g.cat] ?? [], origin, 7, 7, catalog, TODAY, 4)]));
    const matrix = roughMatrix(origin, matrixNodes(options));
    return { groups, options, result: optimize({ groups, options, matrix, priority: "balanced", favIds: [] }) };
  };

  it("never picks a place outside the radius on its own", () => {
    const { options, groups } = plan("هدية", { gift: [place("near", 24.84), place("far", 25.5)] });
    expect(options[groups[0]!.key]!.map((o) => o.id)).toEqual(["near"]);
  });

  it("prefers well-rated places, and relaxes the rating only when fewer than two pass", () => {
    const low = place("low", 24.834, { rating: 3.1 });
    const strict = plan("هدية", { gift: [low, place("a", 24.84), place("b", 24.845)] });
    expect(strict.options[strict.groups[0]!.key]!.map((o) => o.id)).not.toContain("low");
    const relaxed = plan("هدية", { gift: [low, place("a", 24.84)] });
    expect(relaxed.options[relaxed.groups[0]!.key]!.map((o) => o.id)).toContain("low");
  });

  it("puts the supermarket last and still plans when a category has nothing nearby", () => {
    const { result } = plan("حليب وهدية وكوفي", { supermarket: [place("market", 24.834)], gift: [place("gift", 24.85)] });
    expect(result.stops.map((s) => s.name)).toEqual(["gift", "market"]);
  });

  it("searches by the item itself, a named shop by its name, and groceries by store type", () => {
    const group = (over: Partial<ReturnType<typeof groupItems>[number]>) => ({
      key: "k", cat: "bakery" as const, labels: ["دونات"], productIds: [null], brand: null, maxPrice: null, placeHint: null, ...over,
    });
    expect(searchQuery(group({}))).toBe("دونات");
    expect(searchQuery(group({ cat: "clothes", labels: ["ثوب"], search: "ملابس رجالية" }))).toBe("ملابس رجالية");
    expect(searchQuery(group({ cat: "coffee", labels: ["قهوة"], brand: "دنكن" }))).toBe("دنكن");
    expect(searchQuery(group({ cat: "supermarket", labels: ["حليب"], search: "حليب" }))).toBe("سوبرماركت");
    expect(searchQuery(group({ cat: "watches", labels: ["ساعة"], search: "ساعات", placeHint: "جدة" }))).toBe("ساعات في جدة");
  });

  it("looks near first and widens 7 → 15 → 30 → 50 km only when nothing open is in reach", () => {
    expect(reachTiers(7)).toEqual([7, 15, 30, 50]);
    expect(reachTiers(20)).toEqual([20, 30, 50]);
    const far = place("far", 24.833 + 18 / 111); // about 18 km north
    expect(hasOpenWithin([far], origin, 15)).toBe(false);
    expect(hasOpenWithin([far], origin, 30)).toBe(true);
    expect(hasOpenWithin([place("shut", 24.84, { openNow: false })], origin, 7)).toBe(false);
  });

  it("plans a far place when it is the only one, with a soft note on that stop", () => {
    const groups = groupItems(items("هدية"));
    const g = groups[0]!;
    const options = { [g.key]: buildOptions(g, [place("far", 24.833 + 18 / 111)], origin, 7, 30, catalog, TODAY, 4) };
    const result = optimize({ groups, options, matrix: roughMatrix(origin, matrixNodes(options)), priority: "balanced", favIds: [] });
    expect(result.missing).toEqual([]);
    expect(result.stops[0]?.name).toBe("far");
    expect(result.stops[0]?.note).toContain("بعيد شوي");
    expect(result.totalMin).toBeGreaterThan(20);
  });

  it("uses one place for two items when the search found it for both", () => {
    const groups = groupItems([
      { id: "1", cat: "coffee", label: "قهوة", productId: null },
      { id: "2", cat: "bakery", label: "دونات", productId: null },
    ]);
    const [coffee, bakery] = groups;
    const both = place("dunkin", 24.86);
    const cafes = [1, 2, 3, 4, 5].map((i) => place(`cafe${i}`, 24.833 + i * 0.002));
    const bakeries = [1, 2, 3, 4, 5].map((i) => place(`bakery${i}`, 24.833 - i * 0.002));
    const all = {
      [coffee!.key]: candidates(coffee!, [...cafes, both], origin, 7, 7, catalog, TODAY),
      [bakery!.key]: candidates(bakery!, [...bakeries, both], origin, 7, 7, catalog, TODAY),
    };
    const options = shortlistAll(groups, all, 3);
    expect(options[coffee!.key]!.map((o) => o.id)).toContain("dunkin");
    expect(options[bakery!.key]!.map((o) => o.id)).toContain("dunkin");
    expect(options[coffee!.key]!.length).toBeLessThanOrEqual(3);
    const shared = options[coffee!.key]!.find((o) => o.id === "dunkin")!;
    expect(optionTag(shared, options[coffee!.key]!, { groups, options }, coffee!.key)).toBe("يغطي قهوة ودونات");
  });

  it("opens the whole trip in Google Maps with the stops as waypoints", () => {
    const url = tripMapsUrl(origin, [
      { lat: 24.84, lng: 46.68, place_id: "P1" },
      { lat: 24.85, lng: 46.69, place_id: "P2" },
    ]);
    expect(url).toContain("origin=24.833,46.68");
    expect(url).toContain("destination=24.85,46.69");
    expect(url).toContain("destination_place_id=P2");
    expect(url).toContain("waypoint_place_ids=P1");
    expect(url).toContain("travelmode=driving");
  });

  it("opens one stop from its own saved place, and the rest of the trip from where the user is", () => {
    const stop = { name: "دانكن", lat: 21.3362143, lng: 39.6830631, place_id: "PX" };
    expect(stopMapsUrl(stop)).toBe("https://www.google.com/maps/dir/?api=1&destination=21.3362143,39.6830631&destination_place_id=PX&travelmode=driving");
    const rest = tripMapsUrl(null, [{ lat: 21.31, lng: 39.68, place_id: "P1" }, stop]);
    expect(rest).not.toContain("origin=");
    expect(rest).toContain("destination=21.3362143,39.6830631&destination_place_id=PX");
    expect(rest).toContain(`waypoints=${encodeURIComponent("21.31,39.68")}`);
  });

  it("uses one place for coffee and donuts even when only one search found it, unless it adds more than 10 minutes", () => {
    const groups = groupItems([
      { id: "1", cat: "coffee", label: "قهوة", productId: null },
      { id: "2", cat: "bakery", label: "دونات", productId: null },
    ]);
    const [coffee, bakery] = groups;
    const cafe = { ...place("cafe", 24.834), name: "M coffee" };
    const dunkin = { ...place("dunkin", 24.86), name: "دانكن دونتس | drive through" };
    const all = {
      [coffee!.key]: candidates(coffee!, [cafe], origin, 7, 7, catalog, TODAY),
      [bakery!.key]: candidates(bakery!, [dunkin], origin, 7, 7, catalog, TODAY),
    };
    const options = shortlistAll(groups, shareSellers(groups, all, catalog, TODAY), 3);
    expect(options[coffee!.key]!.map((o) => o.id)).toEqual(["cafe", "dunkin"]);
    expect(options[bakery!.key]!.map((o) => o.id)).toEqual(["dunkin"]);
    const ids = ["origin", "cafe", "dunkin"];
    const km = [[0, 1, 4], [1, 0, 4], [4, 4, 0]];
    const near = optimize({ groups, options, matrix: { ids, km, min: [[0, 2, 8], [2, 0, 8], [8, 8, 0]], approx: false }, priority: "balanced", favIds: [] });
    expect(near.stops.map((s) => s.place_id)).toEqual(["dunkin"]);
    expect(near.stops[0]!.covers).toEqual([coffee!.key, bakery!.key]);
    // The café is a 30-minute detour here, so merging is still better; a far Dunkin for coffee alone is never forced.
    const solo = optimize({ groups: [coffee!], options, matrix: { ids, km, min: [[0, 2, 30], [2, 0, 30], [30, 30, 0]], approx: false }, priority: "balanced", favIds: [] });
    expect(solo.stops.map((s) => s.place_id)).toEqual(["cafe"]);
  });

  it("offers a hypermarket for groceries and perfume, but not a named shop", () => {
    const [market, perfume] = groupItems([
      { id: "1", cat: "supermarket", label: "حليب", productId: "milk" },
      { id: "2", cat: "perfume", label: "عطر", productId: null },
    ]);
    const lulu = { ...place("lulu", 24.84), name: "لولو هايبر ماركت" };
    const all = { [market!.key]: candidates(market!, [lulu], origin, 7, 7, catalog, TODAY), [perfume!.key]: [] };
    expect(shareSellers([market!, perfume!], all, catalog, TODAY)[perfume!.key]!.map((o) => o.id)).toEqual(["lulu"]);
    const brand = { ...perfume!, brand: "عبدالصمد القرشي" };
    expect(shareSellers([market!, brand], { ...all, [brand.key]: [] }, catalog, TODAY)[brand.key]).toEqual([]);
  });

  it("keeps only real billiards and bowling venues, and files them under ترفيه", () => {
    const billiards = activityFor("بلياردو")!;
    expect(fitsActivity(billiards, "فايوليت بادل | Violet Padel", ["sports_complex"])).toBe(false);
    expect(fitsActivity(billiards, "مغسلة الملابس", ["laundry"])).toBe(false);
    expect(fitsActivity(billiards, "صالة الملك للبلياردو", [])).toBe(true);
    const bowling = activityFor("بولينج")!;
    expect(fitsActivity(bowling, "Strike Zone", ["bowling_alley"])).toBe(true);
    expect(fitsActivity(bowling, "Padel Club", ["sports_club"])).toBe(false);
    expect(activityFor("قهوة")).toBeNull();
    expect(items("أبي ألعب بلياردو").map((i) => i.cat)).toEqual(["entertainment"]);
    const loose = { category: "other", label: "محل ثاني", items: ["بولينج"], brand: null, max_price: null, place_hint: null };
    expect(itemsFromGroups([loose], catalog.products).items.map((i) => i.cat)).toEqual(["entertainment"]);
  });
});

describe("open budget and time", () => {
  it("reads an open budget or time from the text", () => {
    expect(localAmounts("أبي قهوة بدون ميزانية ووقتي مفتوح")).toMatchObject({ budget: null, time: null, budgetOpen: true, timeOpen: true });
    expect(localAmounts("الميزانية مفتوحة وعندي ساعة")).toMatchObject({ budgetOpen: true, time: 60, timeOpen: false });
  });
  it("never warns or shows a remaining amount when they are open", () => {
    expect(checkPlan(340, 200, 0, 0)).toEqual({ openBudget: true, openTime: true, remainingBudget: 0, remainingMin: 0, overBudget: false, overTime: false });
    expect(checkPlan(340, 60, 300, 120)).toMatchObject({ overBudget: true, remainingBudget: -40 });
    expect(canReview({ text: "كوفي", start: "حي", hours: 0, minutes: 0, timeOpen: true })).toBe(true);
  });
});
