import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { parseNum } from "@/lib/format";
import {
  availableMinutes,
  buildPlan,
  CATS,
  parseErrands,
  STORES,
  uid,
  type Cat,
  type Item,
  type Priority,
  type Stop,
  type Store,
} from "@/lib/planner";

export const EXAMPLE_TEXT = "أبي أشتري هدية لأمي، وأمر على كوفي، وآخذ حليب وبيض وخبز للبيت.";

export interface Draft {
  text: string;
  budget: string;
  hours: string;
  minutes: string;
  start: string;
  priority: Priority;
}

export interface Reminder {
  label: string;
  date: string;
  text: string;
}

export interface TripRecord {
  id: string;
  date: string;
  cats: string;
  stops: number;
  cost: number;
  minutes: number;
  spend: Partial<Record<Cat, number>>;
  isNew?: boolean;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  cat: Cat;
  when: string;
  source: "bank" | "manual";
}

const emptyDraft: Draft = { text: "", budget: "٣٠٠", hours: "٢", minutes: "٠", start: "", priority: "balanced" };

const seedTrips: TripRecord[] = [
  { id: "t1", date: "٤ ديسمبر", cats: "هدية، كوفي، مقاضي", stops: 3, cost: 140, minutes: 95, spend: {} },
  { id: "t2", date: "٢٩ نوفمبر", cats: "مقاضي، صيدلية", stops: 2, cost: 185, minutes: 70, spend: {} },
  { id: "t3", date: "٢٢ نوفمبر", cats: "كوفي، هدية", stops: 2, cost: 110, minutes: 55, spend: {} },
];

const BANK_ROWS: Expense[] = [
  { id: "b1", title: "سوبرماركت الحي", amount: 64.5, cat: "market", when: "اليوم ١٠:٢٤ ص", source: "bank" },
  { id: "b2", title: "كوفي على الطريق", amount: 18, cat: "coffee", when: "أمس ٤:١٠ م", source: "bank" },
];

function useAppState() {
  const [name] = useState("نورة");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [items, setItems] = useState<Item[]>([]);
  const [marketOpen, setMarketOpen] = useState(false);
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [extraMin, setExtraMin] = useState(0);
  const [favs, setFavs] = useState<Store[]>(() => STORES.filter((s) => ["g2", "c1", "m1"].includes(s.id)));
  const [reminder, setReminder] = useState<Reminder | null>({ label: "الكوفي", date: "٤ ديسمبر", text: "أمر على كوفي" });
  const [tripIndex, setTripIndex] = useState<number | null>(null);
  const [trips, setTrips] = useState<TripRecord[]>(seedTrips);
  const [manual, setManual] = useState<Expense[]>([]);
  const [autoOn, setAutoOn] = useState(false);
  const [home, setHome] = useState("حي النرجس");

  const budget = parseNum(draft.budget);
  const available = availableMinutes(parseNum(draft.hours), parseNum(draft.minutes)) + extraMin;

  const patchDraft = useCallback((p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p })), []);

  const addToDraft = useCallback((text: string) => {
    setDraft((d) => {
      const base = d.text.trim().replace(/[.،\s]+$/, "");
      return { ...d, text: base ? `${base}، و${text}.` : `${text}.` };
    });
  }, []);

  const understand = useCallback(
    (text?: string) => {
      const parsed = parseErrands(text ?? draft.text);
      setItems(parsed.items);
      setMarketOpen(parsed.marketOpen);
    },
    [draft.text],
  );

  const makePlan = useCallback(() => {
    setStops(buildPlan(items, draft.priority));
    setExtraMin(0);
    setTripIndex(null);
  }, [items, draft.priority]);

  const replaceStop = useCallback((stopId: string, store: Store) => {
    setStops((list) => list?.map((s) => (s.stopId === stopId ? { ...s, ...store } : s)) ?? null);
  }, []);

  const removeStop = useCallback((stopId: string) => {
    setStops((list) => list?.filter((s) => s.stopId !== stopId) ?? null);
  }, []);

  const postponeStop = useCallback(
    (stopId: string) => {
      const stop = stops?.find((s) => s.stopId === stopId);
      if (!stop) return;
      setReminder({ label: CATS[stop.cat].the, date: "اليوم", text: stop.label });
      removeStop(stopId);
    },
    [stops, removeStop],
  );

  /** Returns true when the store was added, false when removed. */
  const toggleFav = useCallback(
    (store: Store) => {
      const exists = favs.some((f) => f.id === store.id);
      const { id, cat, name: storeName, price, visit, drive, why } = store;
      setFavs((list) =>
        exists ? list.filter((f) => f.id !== id) : [...list, { id, cat, name: storeName, price, visit, drive, why }],
      );
      return !exists;
    },
    [favs],
  );

  const finishTrip = useCallback(
    (actual: number) => {
      if (!stops) return;
      const cost = stops.reduce((t, s) => t + s.price, 0);
      const ratio = cost > 0 ? actual / cost : 1;
      const spend: Partial<Record<Cat, number>> = {};
      for (const s of stops) {
        const key: Cat = s.cat === "other" ? "market" : s.cat;
        spend[key] = (spend[key] ?? 0) + Math.round(s.price * ratio);
      }
      setTrips((list) => [
        {
          id: uid("trip"),
          date: "اليوم",
          cats: stops.map((s) => CATS[s.cat].short).join("، "),
          stops: stops.length,
          cost: actual,
          minutes: stops.reduce((t, s) => t + s.visit + s.drive, 0),
          spend,
          isNew: true,
        },
        ...list,
      ]);
      setStops(null);
      setTripIndex(null);
      setItems([]);
      setMarketOpen(false);
      setDraft(emptyDraft);
    },
    [stops],
  );

  const addExpense = useCallback((amount: number, cat: Cat) => {
    setManual((list) => [
      { id: uid("exp"), title: CATS[cat].short, amount, cat, when: "اليوم", source: "manual" },
      ...list,
    ]);
  }, []);

  const expenses = useMemo(() => [...manual, ...(autoOn ? BANK_ROWS : [])], [manual, autoOn]);

  return {
    name, draft, patchDraft, addToDraft, items, setItems, marketOpen, setMarketOpen, understand,
    stops, makePlan, replaceStop, removeStop, postponeStop, budget, available, extraMin, setExtraMin,
    favs, toggleFav, reminder, setReminder, tripIndex, setTripIndex, trips, finishTrip,
    expenses, manual, addExpense, autoOn, setAutoOn, home, setHome,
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
