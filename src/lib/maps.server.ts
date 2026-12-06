// Google Maps Platform calls, server only. Every call goes through the Lovable connector gateway.
import type { LatLng } from "./planner";
import { activityFor, fitsActivity, hasOpenWithin, type NearPlace, type Place } from "./route-plan";
import { distanceKm } from "./planner";

const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";

async function call(path: string, init: { method?: string; mask?: string; body?: unknown } = {}): Promise<unknown> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const mapsKey = process.env["GOOGLE_MAPS_API_KEY"];
  if (!lovableKey || !mapsKey) throw new Error("Missing Google Maps connector credentials");
  const response = await fetch(`${GATEWAY}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": mapsKey,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.mask ? { "X-Goog-FieldMask": init.mask } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error(`Google Maps request failed [${response.status}] ${path}: ${text}`);
    throw new Error(`Google Maps request failed [${response.status}]: ${text.slice(0, 300)}`);
  }
  return response.json();
}

const point = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });
const PRICE_LEVEL: Record<string, number> = {
  PRICE_LEVEL_FREE: 1,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

interface RawPlace {
  id?: string;
  displayName?: { text?: string };
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  currentOpeningHours?: { openNow?: boolean };
  priceLevel?: string;
  businessStatus?: string;
  types?: string[];
}

/** One Places (New) Text Search around a point. Permanently closed places are dropped. */
export async function searchPlaces(query: string, center: LatLng, radiusKm: number): Promise<Place[]> {
  // An activity (billiards, bowling) keeps only venues whose type or name is that activity.
  const activity = activityFor(query);
  const data = (await call("/places/v1/places:searchText", {
    method: "POST",
    mask: "places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.priceLevel,places.businessStatus,places.types",
    body: {
      textQuery: query,
      ...(activity?.type ? { includedType: activity.type } : {}),
      languageCode: "ar",
      regionCode: "SA",
      pageSize: 20,
      locationBias: { circle: { center: point(center), radius: Math.min(50_000, Math.round(radiusKm * 1000)) } },
    },
  })) as { places?: RawPlace[] };
  const out: Place[] = [];
  for (const p of data.places ?? []) {
    const lat = p.location?.latitude;
    const lng = p.location?.longitude;
    if (!p.id || !p.displayName?.text || lat === undefined || lng === undefined) continue;
    if (p.businessStatus === "CLOSED_PERMANENTLY") continue;
    if (activity && !fitsActivity(activity, p.displayName.text, p.types ?? [])) continue;
    out.push({
      id: p.id,
      name: p.displayName.text,
      lat,
      lng,
      rating: p.rating ?? null,
      reviews: p.userRatingCount ?? 0,
      priceLevel: p.priceLevel ? (PRICE_LEVEL[p.priceLevel] ?? null) : null,
      openNow: p.currentOpeningHours?.openNow ?? null,
    });
  }
  return out;
}

/**
 * Searches near the start first and widens only when nothing open is in reach: each wider search runs
 * only if what was already found has nothing inside that distance. `anywhere` keeps every result (a named shop or area).
 */
export async function searchWidening(query: string, center: LatLng, tiers: number[], anywhere: boolean): Promise<{ places: Place[]; reachKm: number }> {
  const first = tiers[0] ?? 7;
  let pool = await searchPlaces(query, center, first);
  if (anywhere) return { places: pool, reachKm: first };
  for (const km of tiers) {
    if (km !== first && !hasOpenWithin(pool, center, km)) {
      const more = await searchPlaces(query, center, km);
      pool = [...pool, ...more.filter((m) => !pool.some((p) => p.id === m.id))];
    }
    if (hasOpenWithin(pool, center, km)) return { places: pool.filter((p) => distanceKm(center, p) <= km), reachKm: km };
  }
  return { places: [], reachKm: tiers[tiers.length - 1] ?? first };
}

interface RawPeriod {
  open?: { day?: number; hour?: number; minute?: number };
  close?: { day?: number; hour?: number; minute?: number };
}
const WEEK = 7 * 24 * 60;
const weekMinute = (t: { day?: number; hour?: number; minute?: number }) => (t.day ?? 0) * 1440 + (t.hour ?? 0) * 60 + (t.minute ?? 0);

/** Google's opening periods as [from, to) minutes since Sunday 00:00. A period with no closing time means always open. */
function weekHours(periods: RawPeriod[] | undefined): [number, number][] | null {
  if (!periods || periods.length === 0) return null;
  return periods.flatMap((p): [number, number][] => {
    if (!p.open) return [];
    if (!p.close) return [[0, WEEK]];
    const from = weekMinute(p.open);
    const to = weekMinute(p.close);
    return [[from, to > from ? to : to + WEEK]];
  });
}

const NEAR_TYPES: Record<string, NearPlace["cat"]> = {
  cafe: "coffee", coffee_shop: "coffee", supermarket: "supermarket", grocery_store: "supermarket", pharmacy: "pharmacy", drugstore: "pharmacy", bakery: "bakery",
};

/** One Nearby Search around a point: the closest cafés, supermarkets, pharmacies and bakeries. */
export async function nearbyEveryday(center: LatLng, radiusKm: number): Promise<NearPlace[]> {
  const data = (await call("/places/v1/places:searchNearby", {
    method: "POST",
    mask: "places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.regularOpeningHours.periods,places.primaryType,places.types,places.businessStatus",
    body: {
      includedTypes: ["cafe", "supermarket", "pharmacy", "bakery"],
      maxResultCount: 20,
      rankPreference: "DISTANCE",
      languageCode: "ar",
      regionCode: "SA",
      locationRestriction: { circle: { center: point(center), radius: Math.round(radiusKm * 1000) } },
    },
  })) as { places?: (RawPlace & { primaryType?: string; types?: string[]; regularOpeningHours?: { periods?: RawPeriod[] } })[] };
  const out: NearPlace[] = [];
  for (const p of data.places ?? []) {
    const lat = p.location?.latitude;
    const lng = p.location?.longitude;
    const cat = [p.primaryType ?? "", ...(p.types ?? [])].map((t) => NEAR_TYPES[t]).find(Boolean);
    if (!p.id || !p.displayName?.text || lat === undefined || lng === undefined || !cat) continue;
    if (p.businessStatus === "CLOSED_PERMANENTLY") continue;
    out.push({
      id: p.id, name: p.displayName.text, lat, lng, cat, rating: p.rating ?? null, reviews: p.userRatingCount ?? 0,
      hours: weekHours(p.regularOpeningHours?.periods), km: Math.round(distanceKm(center, { lat, lng }) * 10) / 10,
    });
  }
  return out;
}

const seconds = (d: unknown) => (typeof d === "string" && /^[\d.]+s$/.test(d) ? Number(d.slice(0, -1)) : null);

/** One Routes matrix call: drive minutes and km between every pair of points. -1 marks a pair with no route. */
export async function driveMatrix(points: LatLng[]): Promise<{ min: number[][]; km: number[][] }> {
  const waypoints = points.map((p) => ({ waypoint: { location: { latLng: point(p) } } }));
  const cells = (await call("/routes/distanceMatrix/v2:computeRouteMatrix", {
    method: "POST",
    mask: "originIndex,destinationIndex,status,condition,distanceMeters,duration",
    body: { origins: waypoints, destinations: waypoints, travelMode: "DRIVE" },
  })) as { originIndex?: number; destinationIndex?: number; condition?: string; distanceMeters?: number; duration?: string }[];
  const blank = () => points.map(() => points.map(() => -1));
  const min = blank();
  const km = blank();
  for (const c of Array.isArray(cells) ? cells : []) {
    const row = min[c.originIndex ?? 0];
    const kmRow = km[c.originIndex ?? 0];
    const j = c.destinationIndex ?? 0;
    const secs = seconds(c.duration);
    if (!row || !kmRow || j >= points.length || c.condition !== "ROUTE_EXISTS" || secs === null) continue;
    row[j] = Math.round((secs / 60) * 10) / 10;
    kmRow[j] = Math.round((c.distanceMeters ?? 0) / 100) / 10;
  }
  return { min, km };
}

/** The road geometry of the final trip: one encoded line per leg, the last one back to the start. */
export async function routeLegs(origin: LatLng, stops: LatLng[]): Promise<string[]> {
  const way = (p: LatLng) => ({ location: { latLng: point(p) } });
  const data = (await call("/routes/directions/v2:computeRoutes", {
    method: "POST",
    mask: "routes.legs.polyline.encodedPolyline",
    body: { origin: way(origin), destination: way(origin), intermediates: stops.map(way), travelMode: "DRIVE" },
  })) as { routes?: { legs?: { polyline?: { encodedPolyline?: string } }[] }[] };
  const legs = (data.routes?.[0]?.legs ?? []).map((l) => l.polyline?.encodedPolyline ?? "");
  if (legs.length !== stops.length + 1 || legs.some((l) => !l)) throw new Error("Route geometry is incomplete");
  return legs;
}

interface GeocodeResult {
  geometry?: { location?: { lat?: number; lng?: number } };
  address_components?: { long_name?: string; types?: string[] }[];
}

/** Turns typed text (a neighbourhood, a city) into coordinates inside Saudi Arabia. */
export async function geocode(query: string): Promise<LatLng | null> {
  const data = (await call(
    `/maps/api/geocode/json?address=${encodeURIComponent(query)}&language=ar&region=sa&components=country:SA`,
  )) as { results?: GeocodeResult[] };
  const at = data.results?.[0]?.geometry?.location;
  return at?.lat !== undefined && at.lng !== undefined ? { lat: at.lat, lng: at.lng } : null;
}

/** The neighbourhood name at a point, when Google knows one. */
export async function neighbourhoodAt(p: LatLng): Promise<string | null> {
  const data = (await call(`/maps/api/geocode/json?latlng=${p.lat},${p.lng}&language=ar`)) as { results?: GeocodeResult[] };
  for (const type of ["neighborhood", "sublocality", "locality"]) {
    for (const r of data.results ?? []) {
      const part = r.address_components?.find((c) => c.types?.includes(type));
      if (part?.long_name) return part.long_name.replace(/^حي\s+/, "");
    }
  }
  return null;
}
