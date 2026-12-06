// Browser-side reads and writes against Lovable Cloud. Row-level security limits every user to their own rows.
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { asCat, CATS, type Cat, type Catalog, type Group, type Item, type LatLng, type Priority } from "@/lib/planner";
import type { PlanResult, SavedPlan } from "@/lib/route-plan";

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

const SAVED_KEYS = ["profile", "trip", "favorites", "postponed", "expenses"];

/** Runs a write, then refreshes what the screens show. Returns false (with a message) when it fails. */
export function useRun() {
  const qc = useQueryClient();
  return async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      // Only what lives in the database is refreshed; Maps and AI answers stay cached for the session.
      await qc.invalidateQueries({ predicate: (q) => SAVED_KEYS.includes(String(q.queryKey[0])) });
      return true;
    } catch (error) {
      console.error(error);
      toast.error("صار خطأ، جرّب مرة ثانية");
      return false;
    }
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What was found and measured for a trip, kept so edits re-order it without new Maps calls. */
export const planOf = (trip: { plan: Json | null }): SavedPlan | null =>
  trip.plan && typeof trip.plan === "object" && !Array.isArray(trip.plan) ? (trip.plan as unknown as SavedPlan) : null;

const groupsAt = (trip: Trip, stop: TripStop): Group[] => planOf(trip)?.groups.filter((g) => stop.covers.includes(g.key)) ?? [];
/** Every kind of errand one stop serves; a place used for two items has two. */
export const stopCats = (trip: Trip, stop: TripStop): Cat[] => {
  const cats = [...new Set(groupsAt(trip, stop).map((g) => g.cat))];
  return cats.length > 0 ? cats : [asCat(stop.category)];
};
/** The items one stop is for, all of them when it serves two errands. */
export const stopItems = (trip: Trip, stop: TripStop): string =>
  groupsAt(trip, stop).flatMap((g) => g.labels).join("، ") || CATS[asCat(stop.category)].short;

const totalsRow = (r: PlanResult) => ({
  est_cost_sar: round2(r.cost),
  total_minutes: r.totalMin,
  distance_km: r.distanceKm,
  return_min: r.returnMin,
  saved_min: r.savedMin,
  saved_sar: r.savedSar,
});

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
  result: PlanResult;
  plan: SavedPlan;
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
        plan: input.plan as unknown as Json,
        ...totalsRow(input.result),
      })
      .select("id")
      .single(),
  );
  if (input.items.length) {
    must(
      await supabase
        .from("trip_items")
        .insert(
          input.items.map((i) => ({
            trip_id: trip.id, category: i.cat, label: i.label, brand: i.brand ?? null, max_price: i.maxPrice ?? null, place_hint: i.placeHint ?? null,
          })),
        )
        .select("id"),
    );
  }
  await insertStops(trip.id, input.result);
}

async function insertStops(tripId: string, result: PlanResult) {
  if (result.stops.length === 0) return;
  must(
    await supabase
      .from("trip_stops")
      .insert(result.stops.map((s, i) => ({ ...s, trip_id: tripId, order_index: i })))
      .select("id"),
  );
}

/** Replaces a planned trip's stops and totals after an edit or a re-order. */
export async function applyPlan(tripId: string, result: PlanResult, plan: SavedPlan, patch: { priority?: Priority } = {}) {
  must(await supabase.from("trip_stops").delete().eq("trip_id", tripId).select("id"));
  await insertStops(tripId, result);
  must(
    await supabase
      .from("trips")
      .update({ ...totalsRow(result), plan: plan as unknown as Json, ...patch })
      .eq("id", tripId)
      .select("id"),
  );
}

/** Removes a group's items from the trip, optionally keeping them as postponed. */
export async function dropGroups(tripId: string, groups: Group[], postpone: boolean) {
  for (const g of groups) {
    if (postpone) {
      must(
        await supabase
          .from("postponed")
          .insert(g.labels.map((label) => ({ label, category: g.cat, from_trip_id: tripId })))
          .select("id"),
      );
    }
    must(await supabase.from("trip_items").delete().eq("trip_id", tripId).eq("category", g.cat).in("label", g.labels).select("id"));
  }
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
