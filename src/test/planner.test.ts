import { describe, expect, it } from "vitest";

import {
  basketPrice,
  canReview,
  checkPlan,
  nearbyOffers,
  parseErrands,
  groupItems,
  itemsFromGroups,
  type Catalog,
  type StoreRow,
} from "@/lib/planner";
import { buildOptions, optimize, roughMatrix, matrixNodes, tripMapsUrl, type Place } from "@/lib/route-plan";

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

describe("real places", () => {
  const place = (id: string, lat: number, extra: Partial<Place> = {}): Place => ({
    id, name: id, lat, lng: 46.68, rating: 4.4, reviews: 200, priceLevel: 2, openNow: true, ...extra,
  });
  const plan = (text: string, found: Record<string, Place[]>) => {
    const groups = groupItems(items(text));
    const options = Object.fromEntries(groups.map((g) => [g.key, buildOptions(g, found[g.cat] ?? [], origin, 7, catalog, TODAY, 4)]));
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
});
