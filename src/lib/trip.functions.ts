// Server functions the trip screens call. Each one requires a signed-in user: the AI and Maps calls are billed.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { understandText, whyLines } from "./ai.server";
import { driveMatrix, geocode, neighbourhoodAt, routeLegs, searchPlaces } from "./maps.server";
import type { AiGroup } from "./planner";
import type { Place } from "./route-plan";

const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** Free text to groups of errands. Returns null when the AI is unavailable so the screen can fall back. */
export const understandRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(1).max(1000) }).parse(d))
  .handler(async ({ data }): Promise<{ groups: AiGroup[] | null }> => {
    try {
      return { groups: await understandText(data.text) };
    } catch (error) {
      console.error("understand-request failed", error);
      return { groups: null };
    }
  });

/** One Places search per group around the start. A failed search returns null for that group. */
export const findPlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        origin: latLng,
        radiusKm: z.number().min(1).max(50),
        searches: z.array(z.object({ key: z.string().max(200), query: z.string().trim().min(1).max(200) })).min(1).max(12),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ places: Record<string, Place[] | null> }> => {
    const results = await Promise.all(
      data.searches.map(async (s) => {
        try {
          return [s.key, await searchPlaces(s.query, data.origin, data.radiusKm)] as const;
        } catch (error) {
          console.error("places search failed", s.query, error);
          return [s.key, null] as const;
        }
      }),
    );
    return { places: Object.fromEntries(results) };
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
