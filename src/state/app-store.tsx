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
  type Understood,
} from "@/lib/planner";

export const EXAMPLE_TEXT = "أبي أشتري هدية لأمي، وأمر على كوفي، وآخذ حليب وبيض وخبز للبيت.";

/** The request being written, before it becomes a saved trip. */
export interface Draft {
  text: string;
  budget: string;
  hours: string;
  minutes: string;
  /** the user said there is no budget limit; saved as 0 */
  budgetOpen: boolean;
  /** the user said there is no time limit; saved as 0 */
  timeOpen: boolean;
  start: string;
  /** set when the start point came from the device or a saved trip */
  originLat: number | null;
  originLng: number | null;
  priority: Priority;
}

const emptyDraft: Draft = {
  text: "", budget: "٣٠٠", hours: "٢", minutes: "٠", budgetOpen: false, timeOpen: false, start: "", originLat: null, originLng: null, priority: "balanced",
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
  /** budget and time fields the user typed themselves; these are never overwritten from the text */
  const [touched, setTouched] = useState({ budget: false, time: false });
  /** budget and time fields we filled from the text, shown with a lime highlight */
  const [auto, setAuto] = useState({ budget: false, time: false });
  /** a time word we could not place: is it their time, or a watch to buy? */
  const [question, setQuestion] = useState<Understood["unclear_time"]>(null);

  const budget = draft.budgetOpen ? 0 : parseNum(draft.budget);
  const available = draft.timeOpen ? 0 : availableMinutes(parseNum(draft.hours), parseNum(draft.minutes));

  const patchDraft = useCallback((p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p })), []);

  /** The user typed in the budget or time field. */
  const editField = useCallback((field: "budget" | "time", p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p, ...(field === "budget" ? { budgetOpen: false } : { timeOpen: false }) }));
    setTouched((t) => ({ ...t, [field]: true }));
    setAuto((a) => ({ ...a, [field]: false }));
  }, []);

  /** Fills budget and time from what the text said, unless the user already typed them. */
  const fillFromText = useCallback(
    (budgetSar: number | null, timeMin: number | null, open: { budget: boolean; time: boolean } = { budget: false, time: false }) => {
      const fill: Partial<Draft> = {};
      if (!touched.budget) {
        if (budgetSar !== null) Object.assign(fill, { budget: toAr(budgetSar), budgetOpen: false });
        else if (open.budget) fill.budgetOpen = true;
      }
      if (!touched.time) {
        if (timeMin !== null) Object.assign(fill, { hours: toAr(Math.floor(timeMin / 60)), minutes: toAr(timeMin % 60), timeOpen: false });
        else if (open.time) fill.timeOpen = true;
      }
      setDraft((d) => ({ ...d, ...fill }));
      setAuto((a) => ({ budget: a.budget || fill.budgetOpen !== undefined, time: a.time || fill.timeOpen !== undefined }));
    },
    [touched],
  );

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
      budgetOpen: trip.budget_sar <= 0,
      timeOpen: trip.time_min <= 0,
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
    setTouched({ budget: true, time: true });
    setAuto({ budget: false, time: false });
    setQuestion(null);
    setItems(list);
    setMarketOpen(list.some((i) => i.cat === "supermarket"));
  }, []);

  const resetDraft = useCallback(() => {
    setDraft(emptyDraft);
    setItems([]);
    setMarketOpen(false);
    setTouched({ budget: false, time: false });
    setAuto({ budget: false, time: false });
    setQuestion(null);
  }, []);

  return {
    draft, patchDraft, addToDraft, items, setItems, marketOpen, setMarketOpen,
    loadFromTrip, resetDraft, budget, available, editField, fillFromText, auto, question, setQuestion,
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
