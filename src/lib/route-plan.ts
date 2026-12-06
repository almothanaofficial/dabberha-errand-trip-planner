// Choosing real places and their order. Pure functions over what the Maps searches and the drive-time matrix returned.
import { minutesWord, num, sar } from "./format";
import {
  basketPrice,
  CATS,
  distanceKm,
  normalize,
  type Cat,
  type Catalog,
  type Group,
  type LatLng,
  type Priority,
  type StoreRow,
} from "./planner";

/** A real place as returned by the Places search. */
export interface Place {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: number | null;
  reviews: number;
  /** 1 cheap … 4 very expensive; null when Google has none */
  priceLevel: number | null;
  openNow: boolean | null;
}

/** A place that could serve one group, with our estimates for it. */
export interface Option extends Place {
  /** straight-line distance from the start */
  km: number;
  /** estimated spend in SAR, always approximate */
  cost: number;
  visit: number;
  note: string | null;
  /** outside the user's radius (they named the shop or the area) */
  beyond: boolean;
}

/** Drive minutes and km between the start (index 0) and every shortlisted place. -1 means no route. */
export interface Matrix {
  ids: string[];
  min: number[][];
  km: number[][];
  /** true when real drive times were unavailable and distances are straight-line estimates */
  approx: boolean;
}

export interface SavedPlan {
  groups: Group[];
  options: Record<string, Option[]>;
  matrix: Matrix;
  /** encoded road geometry per leg, the last one back to the start; null after the user edits the plan */
  legs: string[] | null;
  radiusKm: number;
}

export interface PlannedStop {
  category: Cat;
  covers: string[];
  place_id: string;
  name: string;
  lat: number;
  lng: number;
  price_level: number | null;
  rating: number | null;
  est_cost_sar: number;
  is_approx: boolean;
  visit_min: number;
  drive_min: number;
  drive_km: number;
  why: string;
  note: string | null;
}

export interface PlanResult {
  stops: PlannedStop[];
  returnMin: number;
  totalMin: number;
  distanceKm: number;
  cost: number;
  /** compared with visiting the nearest branch of each thing in the order written; 0 when not better */
  savedMin: number;
  savedSar: number;
  /** group keys with no open place nearby */
  missing: string[];
}

export const VISIT_MIN: Record<Cat, number> = {
  supermarket: 25, gift: 20, coffee: 10, pharmacy: 10, bakery: 10, clothes: 30, perfume: 20, electronics: 20, restaurant: 45, other: 15,
};
/** Typical spend at a mid-priced place; scaled by Google's price level. Rough figures, always shown as approximate. */
const TYPICAL_SPEND: Record<Cat, number> = {
  supermarket: 0, gift: 100, coffee: 18, pharmacy: 40, bakery: 25, clothes: 200, perfume: 250, electronics: 300, restaurant: 60, other: 50,
};
const LEVEL_FACTOR = [1, 0.7, 1, 1.5, 2.2];
const CHEAP_CHAINS = ["بنده", "الدانوب", "العثيم", "لولو", "كارفور", "panda", "danube", "othaim", "lulu", "carrefour"];
/** Minutes one riyal is worth, per priority. */
const LAMBDA: Record<Priority, number> = { fast: 0.03, balanced: 0.12, cheap: 0.5 };
const NO_ROUTE = 100_000;

const round1 = (n: number) => Math.round(n * 10) / 10;
const fold = (s: string) => normalize(s).toLowerCase();
export const isCheapChain = (name: string) => CHEAP_CHAINS.some((c) => fold(name).includes(fold(c)));

const SEARCH_WORD: Record<Cat, string> = {
  supermarket: "سوبرماركت", gift: "محل هدايا", coffee: "كوفي", pharmacy: "صيدلية", bakery: "مخبز", clothes: "محل ملابس",
  perfume: "محل عطور", electronics: "محل إلكترونيات", restaurant: "مطعم", other: "",
};
const GENERIC = ["مخبوزات", "أكل", "مطعم", "مخبز"];

/** The text we search Maps with for one group. */
export function searchQuery(g: Group): string {
  const first = g.labels[0] ?? "";
  let q = SEARCH_WORD[g.cat];
  if (g.brand) q = g.brand;
  else if (g.cat === "other") q = g.labels.join(" ");
  else if ((g.cat === "bakery" || g.cat === "restaurant") && first && !GENERIC.includes(first)) q = `${q} ${first}`;
  return (g.placeHint ? `${q} في ${g.placeHint}` : q).trim();
}

/** How many places to keep per group so the drive-time matrix and the search over orders stay small. */
export const optionsPerGroup = (groupCount: number) => (groupCount <= 6 ? 4 : groupCount === 7 ? 3 : groupCount === 8 ? 2 : 1);

/** Estimated spend for one group at one place. Groceries use the price database; the rest use price level and category. */
export function estimateCost(g: Group, p: Place, catalog: Catalog, today: string): number {
  const cheap = isCheapChain(p.name);
  if (g.cat === "supermarket") {
    const name = fold(p.name);
    const known = catalog.stores.find((s) => s.category === "supermarket" && s.chain && name.includes(fold(s.chain)));
    const store: StoreRow = known ?? { id: "", name: "", chain: null, category: "supermarket", place_id: null, lat: 0, lng: 0, price_level: 2 };
    const basket = basketPrice(store, g.productIds.map((productId) => ({ productId })), catalog, today).total;
    const factor = known ? 1 : cheap ? 0.93 : (p.priceLevel ?? 0) >= 3 ? 1.12 : 1;
    return Math.round(basket * factor);
  }
  const level = cheap ? 1 : (p.priceLevel ?? 0);
  return Math.round(TYPICAL_SPEND[g.cat] * (LEVEL_FACTOR[level] ?? 1) * (1 + 0.5 * (g.labels.length - 1)));
}

/**
 * Places worth considering for one group: open, inside the radius unless the user named the shop or area,
 * well rated when enough are, and matching a written price when one does.
 */
export function buildOptions(
  g: Group,
  places: Place[],
  origin: LatLng,
  radiusKm: number,
  catalog: Catalog,
  today: string,
  keep: number,
): Option[] {
  const named = !!g.brand;
  const far = !!g.placeHint;
  let list = places.filter((p) => p.openNow !== false).map((p) => ({ ...p, km: distanceKm(origin, p) }));
  list.sort((a, b) => a.km - b.km);
  if (!far) {
    const inside = list.filter((p) => p.km <= radiusKm);
    // A named shop with no branch inside the radius: its nearest branch, wherever it is.
    list = inside.length > 0 || !named ? inside : list.slice(0, 1);
  }
  if (!named) {
    const good = list.filter((p) => (p.rating ?? 0) >= 3.8 && p.reviews >= 20);
    if (good.length >= 2) list = good;
  }
  let options: Option[] = list.map((p) => ({
    ...p,
    cost: estimateCost(g, p, catalog, today),
    visit: VISIT_MIN[g.cat],
    note: null,
    beyond: far || p.km > radiusKm,
  }));
  if (g.maxPrice != null) {
    const max = g.maxPrice;
    const fits = options.filter((o) => o.cost <= max);
    const closest = [...options].sort((a, b) => a.cost - b.cost)[0];
    options = fits.length > 0 ? fits : closest ? [{ ...closest, note: `أقرب سعر لقيناه ${sar(closest.cost)}` }] : [];
  }
  if (named) return options.slice(0, Math.min(keep, 2));
  if (options.length <= keep) return options;
  // The nearest ones, plus the cheapest of the next few so "الأوفر" has a real alternative.
  const picks = options.slice(0, Math.max(1, keep - 1));
  const cheapest = options.slice(picks.length, picks.length + 6).sort((a, b) => a.cost - b.cost)[0];
  if (keep > 1 && cheapest) picks.push(cheapest);
  return picks;
}

/** Every distinct place across the groups; these are the matrix rows after the start. */
export function matrixNodes(options: Record<string, Option[]>): Option[] {
  const seen = new Map<string, Option>();
  for (const list of Object.values(options)) for (const o of list) if (!seen.has(o.id)) seen.set(o.id, o);
  return [...seen.values()];
}

/** Straight-line stand-in for when real drive times cannot be fetched; the plan is then flagged approximate. */
export function roughMatrix(origin: LatLng, nodes: Option[]): Matrix {
  const pts: LatLng[] = [origin, ...nodes];
  const km = pts.map((a) => pts.map((b) => round1(distanceKm(a, b) * 1.4)));
  return { ids: ["origin", ...nodes.map((n) => n.id)], km, min: km.map((row) => row.map((d) => round1(d * 1.8))), approx: true };
}

const permCache = new Map<number, number[][]>();
function permutations(n: number): number[][] {
  const cached = permCache.get(n);
  if (cached) return cached;
  const out: number[][] = [];
  const walk = (rest: number[], done: number[]) => {
    if (rest.length === 0) out.push(done);
    rest.forEach((v, i) => walk([...rest.slice(0, i), ...rest.slice(i + 1)], [...done, v]));
  };
  walk(Array.from({ length: n }, (_, i) => i), []);
  permCache.set(n, out);
  return out;
}

interface Visit {
  node: number;
  option: Option;
  groups: Group[];
  visit: number;
  cost: number;
  market: boolean;
  /** the app picked this place freely (no named shop or area) */
  free: boolean;
}

export interface OptimizeInput {
  groups: Group[];
  options: Record<string, Option[]>;
  matrix: Matrix;
  priority: Priority;
  favIds: string[];
  /** group key → place id that must be used (the user's own choice) */
  fixed?: Record<string, string>;
}

/**
 * One place per group and the visit order with the lowest drive + visit minutes + λ·price, return to the start included.
 * A place found for two groups is used once. Groceries go last; app-chosen stops avoid zig-zags.
 */
export function optimize(input: OptimizeInput): PlanResult {
  const { matrix } = input;
  const index = new Map(matrix.ids.map((id, i) => [id, i]));
  const cell = (m: number[][], a: number, b: number) => {
    const v = m[a]?.[b] ?? -1;
    return v < 0 ? NO_ROUTE : v;
  };
  const min = (a: number, b: number) => cell(matrix.min, a, b);
  const km = (a: number, b: number) => cell(matrix.km, a, b);

  const usable = (g: Group) => (input.options[g.key] ?? []).filter((o) => index.has(o.id));
  const active = input.groups.filter((g) => usable(g).length > 0);
  const missing = input.groups.filter((g) => !active.includes(g)).map((g) => g.key);
  const lists = active.map((g) => {
    const all = usable(g);
    const want = input.fixed?.[g.key];
    const only = want ? all.filter((o) => o.id === want) : [];
    return only.length > 0 ? only : all;
  });

  const visitsFor = (picked: Option[]): Visit[] => {
    const visits: Visit[] = [];
    picked.forEach((option, i) => {
      const g = active[i];
      if (!g) return;
      const same = visits.find((v) => v.option.id === option.id);
      if (same) {
        same.groups.push(g);
        same.visit = Math.max(same.visit, option.visit) + 5;
        same.cost += option.cost;
        same.market ||= g.cat === "supermarket";
        same.free &&= !g.brand && !g.placeHint;
        return;
      }
      visits.push({
        node: index.get(option.id) ?? 0, option, groups: [g], visit: option.visit, cost: option.cost,
        market: g.cat === "supermarket", free: !g.brand && !g.placeHint,
      });
    });
    return visits;
  };

  const tally = (seq: Visit[]) => {
    let drive = 0;
    let dist = 0;
    let prev = 0;
    const legs = seq.map((v) => {
      const leg = { min: Math.max(1, Math.round(min(prev, v.node))), km: round1(km(prev, v.node)) };
      drive += leg.min;
      dist += leg.km;
      prev = v.node;
      return leg;
    });
    const returnMin = seq.length > 0 ? Math.max(1, Math.round(min(prev, 0))) : 0;
    const visit = seq.reduce((t, v) => t + v.visit, 0);
    const cost = seq.reduce((t, v) => t + v.cost, 0);
    return { legs, returnMin, totalMin: drive + returnMin + visit, distanceKm: round1(dist + (seq.length > 0 ? km(prev, 0) : 0)), cost };
  };

  const lambda = LAMBDA[input.priority];
  let best: { score: number; seq: Visit[] } | null = null;
  const picked: Option[] = [];
  const consider = () => {
    const visits = visitsFor(picked);
    for (const order of permutations(visits.length)) {
      const seq = order.map((i) => visits[i]).filter((v): v is Visit => !!v);
      // Groceries last so they stay cold.
      if (seq.some((v, i) => v.market && seq.slice(i + 1).some((later) => !later.market))) continue;
      let score = 0;
      let prev = 0;
      seq.forEach((v, i) => {
        score += min(prev, v.node) + v.visit + lambda * v.cost;
        if (input.favIds.includes(v.option.id)) score -= 3;
        const before = seq[i - 1];
        // No zig-zag: a middle stop should not be much farther from the start than the one before it.
        if (before && i < seq.length - 1 && v.free && km(0, v.node) > 1.4 * km(0, before.node)) score += 25;
        prev = v.node;
      });
      score += min(prev, 0);
      if (!best || score < best.score) best = { score, seq };
    }
  };
  const choose = (i: number) => {
    const list = lists[i];
    if (!list) return consider();
    for (const option of list) {
      picked[i] = option;
      choose(i + 1);
    }
  };
  if (active.length > 0) choose(0);

  const chosen = (best as { score: number; seq: Visit[] } | null)?.seq ?? [];
  const totals = tally(chosen);
  const stops: PlannedStop[] = chosen.map((v, i) => {
    const first = v.groups[0];
    const far = v.groups.some((g) => !!g.placeHint) || v.option.beyond;
    const farNote = far
      ? `مشوار بعيد شوي: ${num(round1(km(0, v.node)))} كم من بدايتك، حوالي ${minutesWord(Math.round(min(0, v.node)))} بالسيارة`
      : null;
    return {
      category: first?.cat ?? "other",
      covers: v.groups.map((g) => g.key),
      place_id: v.option.id,
      name: v.option.name,
      lat: v.option.lat,
      lng: v.option.lng,
      price_level: v.option.priceLevel,
      rating: v.option.rating,
      est_cost_sar: v.cost,
      is_approx: true,
      visit_min: v.visit,
      drive_min: totals.legs[i]?.min ?? 0,
      drive_km: totals.legs[i]?.km ?? 0,
      why: "",
      note: [v.option.note, farNote].filter(Boolean).join(" · ") || null,
    };
  });

  // The plain way: nearest branch of each thing, in the order the user wrote them.
  const nearest = active.map((g) => [...usable(g)].sort((a, b) => min(0, index.get(a.id) ?? 0) - min(0, index.get(b.id) ?? 0))[0]);
  const naiveSeq: Visit[] = [];
  nearest.forEach((option, i) => {
    const g = active[i];
    if (!option || !g) return;
    const last = naiveSeq[naiveSeq.length - 1];
    if (last && last.option.id === option.id) {
      last.visit += option.visit;
      last.cost += option.cost;
    } else {
      naiveSeq.push({ node: index.get(option.id) ?? 0, option, groups: [g], visit: option.visit, cost: option.cost, market: false, free: true });
    }
  });
  const naive = tally(naiveSeq);

  return {
    stops,
    returnMin: totals.returnMin,
    totalMin: totals.totalMin,
    distanceKm: totals.distanceKm,
    cost: totals.cost,
    savedMin: Math.max(0, naive.totalMin - totals.totalMin),
    savedSar: Math.max(0, Math.round(naive.cost - totals.cost)),
    missing,
  };
}

/** Real facts about one stop: what the "why" line may talk about, and nothing else. */
export interface StopFacts {
  name: string;
  kind: string;
  items: string[];
  km_from_previous: number;
  drive_minutes: number;
  rating: number | null;
  reviews: number | null;
  open_now: boolean;
  cheapest_basket: boolean;
  on_the_way: boolean;
  favourite: boolean;
  covers_two_errands: boolean;
  last_so_groceries_stay_cold: boolean;
}

export function stopFacts(result: PlanResult, plan: Pick<SavedPlan, "groups" | "options" | "matrix">, favIds: string[]): StopFacts[] {
  const index = new Map(plan.matrix.ids.map((id, i) => [id, i]));
  const at = (id: string | undefined) => (id ? (index.get(id) ?? 0) : 0);
  const min = (a: number, b: number) => plan.matrix.min[a]?.[b] ?? 0;
  return result.stops.map((s, i) => {
    const groups = plan.groups.filter((g) => s.covers.includes(g.key));
    const first = groups[0];
    const peers = first ? (plan.options[first.key] ?? []) : [];
    const option = peers.find((o) => o.id === s.place_id);
    const prev = at(result.stops[i - 1]?.place_id);
    const next = at(result.stops[i + 1]?.place_id);
    const here = at(s.place_id);
    const detour = min(prev, here) + min(here, next) - min(prev, next);
    return {
      name: s.name,
      kind: CATS[s.category].group,
      items: groups.flatMap((g) => g.labels),
      km_from_previous: s.drive_km,
      drive_minutes: s.drive_min,
      rating: s.rating,
      reviews: option?.reviews ?? null,
      open_now: option?.openNow === true,
      cheapest_basket: s.category === "supermarket" && peers.length > 1 && !!option && peers.every((o) => option.cost <= o.cost),
      on_the_way: !plan.matrix.approx && result.stops.length > 1 && detour <= 4,
      favourite: favIds.includes(s.place_id),
      covers_two_errands: groups.length > 1,
      last_so_groceries_stay_cold: s.category === "supermarket" && i === result.stops.length - 1 && result.stops.length > 1,
    };
  });
}

/** A plain line built from the facts, used when the AI line is unavailable and after the user edits a stop. */
export function factWhy(f: StopFacts): string {
  const parts = [`على بعد ${num(f.km_from_previous)} كم`];
  if (f.favourite) parts.push("من مفضلتك");
  if (f.covers_two_errands) parts.push("يخلّص لك غرضين بوقفة وحدة");
  if (f.cheapest_basket) parts.push("سلّتك عنده أرخص تقريبًا");
  else if (f.on_the_way) parts.push("على طريقك");
  if (f.rating != null) parts.push(`تقييمه ${num(f.rating)}`);
  if (f.open_now) parts.push("مفتوح الحين");
  return `${parts.join("، ")}${f.last_so_groceries_stay_cold ? "، وآخر محطة عشان مقاضيك تبقى باردة" : ""}.`;
}

type Pin = { lat: number | null; lng: number | null; place_id: string | null };
const at = (p: LatLng) => `${p.lat},${p.lng}`;

/** Google Maps directions through every stop, in order. */
export function tripMapsUrl(origin: LatLng, stops: Pin[]): string {
  const pins = stops.filter((s): s is Pin & LatLng => s.lat !== null && s.lng !== null);
  const last = pins[pins.length - 1];
  if (!last) return "https://www.google.com/maps";
  const way = pins.slice(0, -1);
  const params = [`api=1`, `origin=${at(origin)}`, `destination=${at(last)}`];
  if (last.place_id) params.push(`destination_place_id=${last.place_id}`);
  if (way.length > 0) {
    params.push(`waypoints=${encodeURIComponent(way.map(at).join("|"))}`);
    if (way.every((w) => w.place_id)) params.push(`waypoint_place_ids=${encodeURIComponent(way.map((w) => w.place_id).join("|"))}`);
  }
  return `https://www.google.com/maps/dir/?${params.join("&")}&travelmode=driving`;
}

/** Google Maps directions to one stop from wherever the user is. */
export function stopMapsUrl(stop: Pin & { name: string }): string {
  if (stop.lat === null || stop.lng === null) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.name)}`;
  const id = stop.place_id ? `&destination_place_id=${stop.place_id}` : "";
  return `https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}${id}&travelmode=driving`;
}
