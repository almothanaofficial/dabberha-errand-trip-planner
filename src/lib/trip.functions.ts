// Server functions the trip screens call. Each one requires a signed-in user: the AI and Maps calls are billed.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { understandText, whyLines } from "./ai.server";
import { driveMatrix, geocode, nearbyEveryday, neighbourhoodAt, routeLegs, searchWidening } from "./maps.server";
import type { Understood } from "./planner";
import { reachTiers, type NearPlace, type Place } from "./route-plan";

const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** Free text to groups of errands, budget and time. Null when the AI is unavailable so the screen can fall back. */
export const understandRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(1).max(1000) }).parse(d))
  .handler(async ({ data }): Promise<{ understood: Understood | null }> => {
    try {
      return { understood: await understandText(data.text) };
    } catch (error) {
      console.error("understand-request failed", error);
      return { understood: null };
    }
  });

/** One search per group, near the start first and wider only when nothing is in reach. A failed search returns null. */
export const findPlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        origin: latLng,
        radiusKm: z.number().min(1).max(50),
        searches: z
          .array(z.object({ key: z.string().max(200), query: z.string().trim().min(1).max(200), anywhere: z.boolean() }))
          .min(1)
          .max(12),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ found: Record<string, { places: Place[]; reachKm: number } | null> }> => {
    const tiers = reachTiers(data.radiusKm);
    const results = await Promise.all(
      data.searches.map(async (s) => {
        try {
          return [s.key, await searchWidening(s.query, data.origin, tiers, s.anywhere)] as const;
        } catch (error) {
          console.error("places search failed", s.query, error);
          return [s.key, null] as const;
        }
      }),
    );
    return { found: Object.fromEntries(results) };
  });

/** Everyday places around the home, for the Home screen. Null when unavailable. */
export const aroundHome = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ origin: latLng, radiusKm: z.number().min(1).max(15) }).parse(d))
  .handler(async ({ data }): Promise<{ places: NearPlace[] | null }> => {
    try {
      return { places: await nearbyEveryday(data.origin, data.radiusKm) };
    } catch (error) {
      console.error("nearby search failed", error);
      return { places: null };
    }
  });

/** The road line of a trip whose order changed after planning. Null when unavailable. */
export const routeLines = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ origin: latLng, stops: z.array(latLng).min(1).max(12) }).parse(d))
  .handler(async ({ data }): Promise<{ legs: string[] | null }> => {
    try {
      return { legs: await routeLegs(data.origin, data.stops) };
    } catch (error) {
      console.error("route geometry failed", error);
      return { legs: null };
    }
  });

/** One Routes matrix call for the start and every shortlisted place. Null when unavailable. */
export const driveTimes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ points: z.array(latLng).min(2).max(25) }).parse(d))
  .handler(async ({ data }): Promise<{ matrix: { min: number[][]; km: number[][] } | null }> => {
    try {
      return { matrix: await driveMatrix(data.points) };
    } catch (error) {
      console.error("drive matrix failed", error);
      return { matrix: null };
    }
  });

const facts = z.object({
  name: z.string().max(200),
  kind: z.string().max(60),
  items: z.array(z.string().max(80)).max(30),
  km_from_previous: z.number(),
  drive_minutes: z.number(),
  rating: z.number().nullable(),
  reviews: z.number().nullable(),
  open_now: z.boolean(),
  cheapest_basket: z.boolean(),
  on_the_way: z.boolean(),
  favourite: z.boolean(),
  covers_two_errands: z.boolean(),
  last_so_groceries_stay_cold: z.boolean(),
});

/** For the chosen plan: one AI call for the "why" lines and one Routes call for the road geometry. */
export const describePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ origin: latLng, stops: z.array(latLng).min(1).max(12), facts: z.array(facts).min(1).max(12) }).parse(d))
  .handler(async ({ data }): Promise<{ why: string[] | null; legs: string[] | null }> => {
    const [why, legs] = await Promise.all([
      whyLines(data.facts).catch((error) => {
        console.error("why lines failed", error);
        return null;
      }),
      routeLegs(data.origin, data.stops).catch((error) => {
        console.error("route geometry failed", error);
        return null;
      }),
    ]);
    return { why, legs };
  });

/** Typed neighbourhood or city to coordinates. */
export const geocodeText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ query: z.string().trim().min(2).max(200) }).parse(d))
  .handler(async ({ data }): Promise<{ at: { lat: number; lng: number } | null }> => {
    try {
      return { at: await geocode(data.query) };
    } catch (error) {
      console.error("geocode failed", error);
      return { at: null };
    }
  });

/** The neighbourhood name at a pin. */
export const neighbourhoodOf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => latLng.parse(d))
  .handler(async ({ data }): Promise<{ name: string | null }> => {
    try {
      return { name: await neighbourhoodAt(data) };
    } catch (error) {
      console.error("reverse geocode failed", error);
      return { name: null };
    }
  });
