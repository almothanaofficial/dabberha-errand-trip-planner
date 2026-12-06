import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

import { parseNum, toAr } from "@/lib/format";
import {
  asCat,
  availableMinutes,
  matchProducts,
  uid,
  type Item,
  type Priority,
  type ProductRow,
} from "@/lib/planner";

export const EXAMPLE_TEXT = "أبي أشتري هدية لأمي، وأمر على كوفي، وآخذ حليب وبيض وخبز للبيت.";

/** The request being written, before it becomes a saved trip. */
export interface Draft {
  text: string;
  budget: string;
  hours: string;
  minutes: string;
  start: string;
  /** set when the start point came from the device or a saved trip */
  originLat: number | null;
  originLng: number | null;
  priority: Priority;
}

const emptyDraft: Draft = {
  text: "", budget: "٣٠٠", hours: "٢", minutes: "٠", start: "", originLat: null, originLng: null, priority: "balanced",
};

interface TripLike {
  raw_text: string;
  budget_sar: number;
  time_min: number;
  priority: string;
  origin_label: string | null;
  origin_lat: number | null;
  origin_lng: number | null;
  trip_items: { category: string; label: string; brand: string | null; max_price: number | null; place_hint: string | null }[];
}

function useAppState() {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [items, setItems] = useState<Item[]>([]);
  const [marketOpen, setMarketOpen] = useState(false);
  /** a wider search radius the user asked for on this request; null uses their profile's */
  const [radiusKm, setRadiusKm] = useState<number | null>(null);

  const budget = parseNum(draft.budget);
  const available = availableMinutes(parseNum(draft.hours), parseNum(draft.minutes));

  const patchDraft = useCallback((p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p })), []);

  const addToDraft = useCallback((text: string) => {
    setDraft((d) => {
      const base = d.text.trim().replace(/[.،\s]+$/, "");
      return { ...d, text: base ? `${base}، و${text}.` : `${text}.` };
    });
  }, []);

  /** Refills the request from a saved trip, to repeat it or plan it again. */
  const loadFromTrip = useCallback((trip: TripLike, products: ProductRow[]) => {
    setDraft({
      text: trip.raw_text,
      budget: toAr(trip.budget_sar),
      hours: toAr(Math.floor(trip.time_min / 60)),
      minutes: toAr(trip.time_min % 60),
      start: trip.origin_label ?? "",
      originLat: trip.origin_lat,
      originLng: trip.origin_lng,
      priority: trip.priority === "fast" || trip.priority === "cheap" ? trip.priority : "balanced",
    });
    const list = trip.trip_items.map((i) => {
      const cat = asCat(i.category);
      const product = cat === "supermarket" ? products.find((p) => p.name_ar === i.label) ?? matchProducts(i.label, products)[0] : undefined;
      return { id: uid(cat), cat, label: i.label, productId: product?.id ?? null, brand: i.brand, maxPrice: i.max_price, placeHint: i.place_hint };
    });
    setRadiusKm(null);
    setItems(list);
    setMarketOpen(list.some((i) => i.cat === "supermarket"));
  }, []);

  const resetDraft = useCallback(() => {
    setDraft(emptyDraft);
    setItems([]);
    setMarketOpen(false);
    setRadiusKm(null);
  }, []);

  return {
    draft, patchDraft, addToDraft, items, setItems, marketOpen, setMarketOpen,
    loadFromTrip, resetDraft, budget, available, radiusKm, setRadiusKm,
  };
}

type AppState = ReturnType<typeof useAppState>;
const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const value = useAppState();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
