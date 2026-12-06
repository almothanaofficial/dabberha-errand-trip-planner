import { describe, expect, it } from "vitest";

import {
  basketPrice,
  buildPlan,
  canReview,
  checkPlan,
  isCheapest,
  nearbyOffers,
  parseErrands,
  quote,
  type Catalog,
  type StoreRow,
} from "@/lib/planner";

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

  it("calls a store the cheapest only when its basket after offers is the lowest", () => {
    const list = items("حليب وبيض");
    const during = [A, B].map((s) => quote(s, list, origin, catalog, TODAY));
    const after = [A, B].map((s) => quote(s, list, origin, catalog, "2026-12-11"));
    expect(isCheapest(during[0]!, during)).toBe(true); // 21.5 vs 22
    expect(isCheapest(after[0]!, after)).toBe(false); // 23 vs 22
  });
});

describe("planning", () => {
  it("picks stores within the radius and puts groceries last", () => {
    const stops = buildPlan({ items: items("هدية وحليب وبيض"), priority: "cheap", origin, radiusKm: 7, catalog, favPlaceIds: [], today: TODAY });
    expect(stops.map((s) => s.name)).toEqual(["G", "A"]);
    expect(stops[1]?.why).toContain("الأرخص لطلبك");
  });

  it("flags a plan over budget or over time", () => {
    const stops = [{ est_cost_sar: 80, visit_min: 20, drive_min: 7 }, { est_cost_sar: 60, visit_min: 30, drive_min: 8 }];
    expect(checkPlan(stops, 300, 120)).toMatchObject({ cost: 140, minutes: 65, remainingBudget: 160, remainingMin: 55, overBudget: false, overTime: false });
    expect(checkPlan(stops, 100, 120).overBudget).toBe(true);
    expect(checkPlan(stops, 300, 60).overTime).toBe(true);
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
});
