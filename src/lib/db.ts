// Browser-side reads and writes against Lovable Cloud. Row-level security limits every user to their own rows.
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { distanceKm, type Catalog, type Item, type LatLng, type PlannedStop, type Priority } from "@/lib/planner";

export type Profile = Tables<"profiles">;
export type TripStop = Tables<"trip_stops">;
export type TripItem = Tables<"trip_items">;
export type Trip = Tables<"trips"> & { trip_stops: TripStop[]; trip_items: TripItem[] };
export type Favorite = Tables<"favorites">;
export type Postponed = Tables<"postponed">;
export type Expense = Tables<"expenses">;

type Result<T> = { data: T; error: { message: string } | null };
function must<T>(r: Result<T>): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}
function list<T>(r: Result<T[] | null>): T[] {
  return must(r) ?? [];
}
function one<T>(r: Result<T>): NonNullable<T> {
  const row = must(r);
  if (row == null) throw new Error("row not found");
  return row;
}

const TRIP_SELECT = "*, trip_stops(*), trip_items(*)";
const sorted = (t: Trip): Trip => ({ ...t, trip_stops: [...t.trip_stops].sort((a, b) => a.order_index - b.order_index) });

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: async (): Promise<Profile | null> => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    return must(await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle());
  },
});

export const catalogQuery = queryOptions({
  queryKey: ["catalog"],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<Catalog> => {
    const [stores, products, prices, offers] = await Promise.all([
      supabase.from("stores").select("*"),
      supabase.from("products").select("*"),
      supabase.from("prices").select("*"),
      supabase.from("weekly_offers").select("*"),
    ]);
    return { stores: list(stores), products: list(products), prices: list(prices), offers: list(offers) };
  },
});

/** The trip being planned or driven right now, if any. */
export const currentTripQuery = queryOptions({
  queryKey: ["trip", "current"],
  queryFn: async (): Promise<Trip | null> => {
    const row = must(
      await supabase
        .from("trips")
        .select(TRIP_SELECT)
        .in("status", ["planned", "in_progress"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    );
    return row ? sorted(row) : null;
  },
});

export const doneTripsQuery = queryOptions({
  queryKey: ["trip", "done"],
  queryFn: async (): Promise<Trip[]> =>
    list(
      await supabase.from("trips").select(TRIP_SELECT).eq("status", "done").order("created_at", { ascending: false }).limit(200),
    ).map(sorted),
});

export const favoritesQuery = queryOptions({
  queryKey: ["favorites"],
  queryFn: async (): Promise<Favorite[]> =>
    list(await supabase.from("favorites").select("*").order("created_at", { ascending: true })),
});

export const postponedQuery = queryOptions({
  queryKey: ["postponed"],
  queryFn: async (): Promise<Postponed[]> =>
    list(await supabase.from("postponed").select("*").order("created_at", { ascending: false })),
});

export const expensesQuery = queryOptions({
  queryKey: ["expenses"],
  queryFn: async (): Promise<Expense[]> =>
    list(await supabase.from("expenses").select("*").order("spent_at", { ascending: false }).limit(1000)),
});

/** Runs a write, then refreshes what the screens show. Returns false (with a message) when it fails. */
export function useRun() {
  const qc = useQueryClient();
  return async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "catalog" });
      return true;
    } catch (error) {
      console.error(error);
      toast.error("صار خطأ، جرّب مرة ثانية");
      return false;
    }
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function totalsOf(origin: LatLng | null, stops: { lat: number | null; lng: number | null; est_cost_sar: number; visit_min: number; drive_min: number }[]) {
  let km = 0;
  let from = origin;
  for (const s of stops) {
    if (s.lat === null || s.lng === null) continue;
    const here = { lat: s.lat, lng: s.lng };
    if (from) km += distanceKm(from, here) * 1.4;
    from = here;
  }
  return {
    est_cost_sar: round2(stops.reduce((t, s) => t + s.est_cost_sar, 0)),
    total_minutes: stops.reduce((t, s) => t + s.visit_min + s.drive_min, 0),
    distance_km: Math.round(km * 10) / 10,
  };
}

const stopRow = ({ km: _km, ...stop }: PlannedStop) => stop;

export async function saveProfile(p: {
  name: string;
  role: string;
  city: string;
  home_label: string;
  home_lat: number | null;
  home_lng: number | null;
}) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("not signed in");
  must(await supabase.from("profiles").upsert({ id: data.user.id, ...p }).select("id"));
}

export async function updateHome(home_label: string, at: LatLng | null) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("not signed in");
  must(
    await supabase
      .from("profiles")
      .update({ home_label, home_lat: at?.lat ?? null, home_lng: at?.lng ?? null })
      .eq("id", data.user.id)
      .select("id"),
  );
}

export async function createTrip(input: {
  rawText: string;
  budget: number;
  timeMin: number;
  priority: Priority;
  origin: LatLng;
  originLabel: string;
  items: Item[];
  stops: PlannedStop[];
}) {
  // Only one trip is open at a time.
  must(await supabase.from("trips").update({ status: "cancelled" }).in("status", ["planned", "in_progress"]).select("id"));
  const trip = one(
    await supabase
      .from("trips")
      .insert({
        raw_text: input.rawText,
        budget_sar: input.budget,
        time_min: input.timeMin,
        priority: input.priority,
        origin_lat: input.origin.lat,
        origin_lng: input.origin.lng,
        origin_label: input.originLabel,
        ...totalsOf(input.origin, input.stops),
      })
      .select("id")
      .single(),
  );
  if (input.items.length) {
    must(
      await supabase
        .from("trip_items")
        .insert(input.items.map((i) => ({ trip_id: trip.id, category: i.cat, label: i.label })))
        .select("id"),
    );
  }
  if (input.stops.length) {
    must(
      await supabase
        .from("trip_stops")
        .insert(input.stops.map((s, i) => ({ ...stopRow(s), trip_id: trip.id, order_index: i })))
        .select("id"),
    );
  }
}

export async function refreshTotals(tripId: string) {
  const trip = one(await supabase.from("trips").select(TRIP_SELECT).eq("id", tripId).single());
  const origin = trip.origin_lat !== null && trip.origin_lng !== null ? { lat: trip.origin_lat, lng: trip.origin_lng } : null;
  must(await supabase.from("trips").update(totalsOf(origin, sorted(trip).trip_stops)).eq("id", tripId).select("id"));
}

export async function replaceStop(tripId: string, stopId: string, stop: PlannedStop) {
  must(await supabase.from("trip_stops").update(stopRow(stop)).eq("id", stopId).select("id"));
  await refreshTotals(tripId);
}

export async function removeStop(tripId: string, stopId: string) {
  must(await supabase.from("trip_stops").delete().eq("id", stopId).select("id"));
  await refreshTotals(tripId);
}

export async function postponeStop(tripId: string, stop: TripStop, label: string) {
  must(await supabase.from("postponed").insert({ label, category: stop.category, from_trip_id: tripId }).select("id"));
  await removeStop(tripId, stop.id);
}

export async function setTripTime(tripId: string, timeMin: number) {
  must(await supabase.from("trips").update({ time_min: timeMin }).eq("id", tripId).select("id"));
}

export async function startTrip(tripId: string) {
  must(await supabase.from("trips").update({ status: "in_progress" }).eq("id", tripId).select("id"));
}

export async function arriveAt(trip: Trip, stop: TripStop) {
  must(await supabase.from("trip_stops").update({ arrived_at: new Date().toISOString() }).eq("id", stop.id).select("id"));
  must(await supabase.from("trips").update({ current_step: trip.current_step + 1 }).eq("id", trip.id).select("id"));
}

/** Closes the trip and records what was spent, split across its stops. */
export async function finishTrip(trip: Trip, actual: number) {
  const ratio = trip.est_cost_sar > 0 ? actual / trip.est_cost_sar : 1;
  must(
    await supabase
      .from("trips")
      .update({ status: "done", actual_cost_sar: actual, current_step: trip.trip_stops.length })
      .eq("id", trip.id)
      .select("id"),
  );
  if (trip.trip_stops.length) {
    must(
      await supabase
        .from("expenses")
        .insert(
          trip.trip_stops.map((s) => ({
            trip_id: trip.id,
            amount_sar: round2(s.est_cost_sar * ratio),
            category: s.category,
            merchant: s.name,
            source: "trip_estimate",
          })),
        )
        .select("id"),
    );
  }
}

export async function addFavorite(place_id: string, name: string, category: string) {
  must(await supabase.from("favorites").insert({ place_id, name, category }).select("id"));
}
export async function removeFavorite(id: string) {
  must(await supabase.from("favorites").delete().eq("id", id).select("id"));
}
export async function addPostponed(label: string, category: string) {
  must(await supabase.from("postponed").insert({ label, category }).select("id"));
}
export async function removePostponed(id: string) {
  must(await supabase.from("postponed").delete().eq("id", id).select("id"));
}
export async function addExpense(amount_sar: number, category: string) {
  must(await supabase.from("expenses").insert({ amount_sar, category, source: "manual" }).select("id"));
}
