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

/** An everyday place near the home, shown on the Home screen. */
export interface NearPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  cat: "coffee" | "supermarket" | "pharmacy" | "bakery";
  rating: number | null;
  reviews: number;
  /** weekly opening hours as [from, to) minutes since Sunday 00:00; null when Google has none */
  hours: [number, number][] | null;
  km: number;
}

/** How far we look: the user's own radius first, then wider and wider. Never past 50 km on our own. */
export const reachTiers = (baseKm: number) => [baseKm, ...[15, 30, 50].filter((km) => km > baseKm)];

/** Whether something not known to be closed is within the distance. */
export const hasOpenWithin = (places: Place[], origin: LatLng, km: number) =>
  places.some((p) => p.openNow !== false && distanceKm(origin, p) <= km);

/** A place that could serve one group, with our estimates for it. */
export interface Option extends Place {
  /** straight-line distance from the start */
  km: number;
  /** estimated spend in SAR, always approximate */
  cost: number;
  visit: number;
  note: string | null;
  /** outside the user's own radius: nothing nearer was found, or they named the shop or the area */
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
  /** the user's own radius when the trip was planned */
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
  supermarket: 25, gift: 20, coffee: 10, pharmacy: 10, bakery: 10, clothes: 30, perfume: 20, electronics: 20, restaurant: 45, watches: 20, entertainment: 60, other: 15,
};
/** Typical spend at a mid-priced place; scaled by Google's price level. Rough figures, always shown as approximate. */
const TYPICAL_SPEND: Record<Cat, number> = {
  supermarket: 0, gift: 100, coffee: 18, pharmacy: 40, bakery: 25, clothes: 200, perfume: 250, electronics: 300, restaurant: 60, watches: 300, entertainment: 60, other: 50,
};
const LEVEL_FACTOR = [1, 0.7, 1, 1.5, 2.2];
const CHEAP_CHAINS = ["بنده", "الدانوب", "العثيم", "لولو", "كارفور", "panda", "danube", "othaim", "lulu", "carrefour"];
/** Minutes one riyal is worth, per priority. */
const LAMBDA: Record<Priority, number> = { fast: 0.03, balanced: 0.12, cheap: 0.5 };
const NO_ROUTE = 100_000;

const round1 = (n: number) => Math.round(n * 10) / 10;
const fold = (s: string) => normalize(s).toLowerCase();
export const isCheapChain = (name: string) => CHEAP_CHAINS.some((c) => fold(name).includes(fold(c)));

/** Minutes a combined stop may add before two separate stops are preferred. */
const MERGE_BONUS = 10;
const named = (name: string, list: string[]) => list.some((w) => fold(name).includes(fold(w)));
const DONUT_CAFES = ["دنكن", "دانكن", "dunkin", "كرسبي", "كريسبي", "krispy", "تيم هورتنز", "tim hortons"];
const HYPERMARKETS = ["هايبر", "hyper", "لولو", "lulu", "كارفور", "carrefour", "الدانوب", "danube"];
const HYPER_SELLS: Cat[] = ["supermarket", "bakery", "perfume", "electronics", "clothes"];

/** Whether a place is known by its name to sell what a group needs, whichever search found it. */
export function sellsByName(name: string, g: Group): boolean {
  if (g.brand || g.placeHint) return false;
  if (named(name, DONUT_CAFES)) return g.cat === "coffee" || (g.cat === "bakery" && g.labels.every((l) => /دونات|donut/.test(fold(l))));
  if (named(name, HYPERMARKETS)) return HYPER_SELLS.includes(g.cat);
  return false;
}

/**
 * Offers a place found for one group to every other group it also sells for (Dunkin: coffee and donuts;
 * a hypermarket: groceries and perfume), so one stop can serve both.
 */
export function shareSellers(groups: Group[], all: Record<string, Option[]>, catalog: Catalog, today: string): Record<string, Option[]> {
  const out: Record<string, Option[]> = {};
  for (const g of groups) out[g.key] = [...(all[g.key] ?? [])];
  for (const from of groups) {
    for (const o of all[from.key] ?? []) {
      for (const g of groups) {
        const list = out[g.key];
        if (g === from || !list || list.some((x) => x.id === o.id) || !sellsByName(o.name, g)) continue;
        const cost = estimateCost(g, o, catalog, today);
        if (g.maxPrice != null && cost > g.maxPrice) continue;
        list.push({ ...o, cost, visit: VISIT_MIN[g.cat], note: null });
      }
    }
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.km - b.km);
  return out;
}

/** An activity that must match the place itself: a search for one never returns another kind of venue. */
export interface Activity {
  words: string[];
  /** Google's place type for it, when it has one */
  type: string | null;
}
const ACTIVITIES: Activity[] = [
  { words: ["بلياردو", "بليارد", "سنوكر", "billiard", "snooker", "pool hall"], type: null },
  { words: ["بولينج", "بولنج", "بولينق", "bowling"], type: "bowling_alley" },
];
export const activityFor = (query: string): Activity | null => ACTIVITIES.find((a) => named(query, a.words)) ?? null;
/** A result is kept only when its type or its name says it is that activity (never padel or a laundry for billiards). */
export const fitsActivity = (a: Activity, name: string, types: string[]) => (a.type !== null && types.includes(a.type)) || named(name, a.words);

const SEARCH_WORD: Record<Cat, string> = {
  supermarket: "سوبرماركت", gift: "هدايا", coffee: "قهوة", pharmacy: "صيدلية", bakery: "مخبز", clothes: "ملابس",
  perfume: "عطور", electronics: "إلكترونيات", restaurant: "مطعم", watches: "ساعات", entertainment: "ترفيه", other: "",
};

/**
 * The text we search Maps with for one group: the thing itself, so any shop that sells it can match
 * ("دونات" finds donut shops and bakeries). A named shop is searched by name; a named area is added to the text.
 */
export function searchQuery(g: Group): string {
  const first = g.labels[0] ?? "";
  let q = g.search?.trim() || "";
  if (g.brand) q = g.brand;
  else if (g.cat === "supermarket" || g.cat === "pharmacy") q = SEARCH_WORD[g.cat];
  else if (!q) q = first && first.split(/\s+/).length <= 2 ? first : SEARCH_WORD[g.cat] || first;
  return (g.placeHint ? `${q} في ${g.placeHint}` : q).trim();
}

/** How many places to keep per group, so the start plus every place fits one drive-time matrix (25 points). */
export const optionsPerGroup = (groupCount: number) => Math.max(1, Math.min(5, Math.floor(24 / Math.max(1, groupCount))));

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

/** How good a place looks before drive times are known: rating weighed by how many people rated it, open now, and closeness. */
const appeal = (o: Option) => (o.rating ?? 3.5) * Math.log10(o.reviews + 10) + (o.openNow === true ? 1 : 0) - o.km * 0.6;

/**
 * Every place worth considering for one group, nearest first: not closed, within reach unless the user named
 * the shop or area, well rated when enough are, and matching a written price when one does.
 * `baseKm` is the user's own radius; `reachKm` is how far the search had to go to find something.
 */
export function candidates(g: Group, places: Place[], origin: LatLng, baseKm: number, reachKm: number, catalog: Catalog, today: string): Option[] {
  const named = !!g.brand;
  const far = !!g.placeHint;
  let list = places.filter((p) => p.openNow !== false).map((p) => ({ ...p, km: distanceKm(origin, p) }));
  list.sort((a, b) => a.km - b.km);
  if (!far) {
    const inside = list.filter((p) => p.km <= Math.max(baseKm, reachKm));
    // A named shop with no branch in reach: its nearest branch, wherever it is.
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
    beyond: far || p.km > baseKm,
  }));
  if (g.maxPrice != null) {
    const max = g.maxPrice;
    const fits = options.filter((o) => o.cost <= max);
    const closest = [...options].sort((a, b) => a.cost - b.cost)[0];
    options = fits.length > 0 ? fits : closest ? [{ ...closest, note: `أقرب سعر لقيناه ${sar(closest.cost)}` }] : [];
  }
  return options;
}

/** The few to measure: the nearest, the best looking ones, and the cheapest so "الأوفر" has a real alternative. */
export function shortlist(g: Group, all: Option[], keep: number): Option[] {
  if (g.brand) return all.slice(0, Math.min(keep, 2));
  if (all.length <= keep) return all;
  const picks: Option[] = [];
  const add = (o: Option | undefined) => {
    if (o && picks.length < keep && !picks.includes(o)) picks.push(o);
  };
  add(all[0]);
  const ranked = [...all].sort((a, b) => appeal(b) - appeal(a));
  for (const o of ranked) if (picks.length < keep - 1) add(o);
  add([...all].filter((o) => !picks.includes(o)).sort((a, b) => a.cost - b.cost)[0]);
  for (const o of ranked) add(o);
  return picks.sort((a, b) => a.km - b.km);
}

export function buildOptions(g: Group, places: Place[], origin: LatLng, baseKm: number, reachKm: number, catalog: Catalog, today: string, keep: number): Option[] {
  return shortlist(g, candidates(g, places, origin, baseKm, reachKm, catalog, today), keep);
}

/**
 * Shortlists every group, then makes sure a place that turned up for two groups (a donut shop that also
 * sells coffee) is on both lists, so the plan can use it once and save a stop.
 */
export function shortlistAll(groups: Group[], all: Record<string, Option[]>, keep: number): Record<string, Option[]> {
  const out: Record<string, Option[]> = {};
  for (const g of groups) out[g.key] = shortlist(g, all[g.key] ?? [], keep);
  for (const g of groups) {
    const mine = all[g.key] ?? [];
    for (const other of groups) {
      if (other === g) continue;
      const shared = mine.find((o) => (all[other.key] ?? []).some((x) => x.id === o.id));
      if (!shared) continue;
      for (const [key, pool] of [[g.key, mine], [other.key, all[other.key] ?? []]] as const) {
        const list = out[key] ?? [];
        const own = pool.find((o) => o.id === shared.id);
        if (!own || list.some((o) => o.id === shared.id)) continue;
        if (list.length >= keep && list.length > 1) list.pop();
        list.push(own);
        out[key] = list.sort((a, b) => a.km - b.km);
      }
    }
  }
  return out;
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
      // One place for two errands wins unless it adds more than ten minutes.
      let score = -MERGE_BONUS * seq.reduce((t, v) => t + v.groups.length - 1, 0);
      let prev = 0;
      seq.forEach((v, i) => {
        score += min(prev, v.node) + v.visit + lambda * v.cost;
        if (input.favIds.includes(v.option.id)) score -= 3;
        // Better-rated places win a close call.
        score -= ((v.option.rating ?? 4) - 4) * 3;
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
      ? `بعيد شوي: ${num(round1(km(0, v.node)))} كم · ${minutesWord(Math.round(min(0, v.node)))} طريق، يزيد وقت رحلتك`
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

/** Drive minutes and km from the start to a place, from the saved matrix; null when it was not measured. */
export function fromStart(matrix: Matrix, placeId: string): { min: number; km: number } | null {
  const i = matrix.ids.indexOf(placeId);
  const min = matrix.min[0]?.[i] ?? -1;
  const km = matrix.km[0]?.[i] ?? -1;
  return i > 0 && min >= 0 && km >= 0 ? { min: Math.max(1, Math.round(min)), km: round1(km) } : null;
}

/** The one thing that sets an alternative apart from the others on the list. */
export function optionTag(o: Option, peers: Option[], plan: Pick<SavedPlan, "groups" | "options">, groupKey: string): string | null {
  const also = plan.groups.filter((g) => g.key !== groupKey && (plan.options[g.key] ?? []).some((x) => x.id === o.id));
  const mine = plan.groups.find((g) => g.key === groupKey);
  if (also.length > 0 && mine) return `يغطي ${[mine, ...also].map((g) => g.labels[0] ?? CATS[g.cat].short).join(" و")}`;
  if (peers.length < 2) return null;
  const others = peers.filter((p) => p.id !== o.id);
  if (others.every((p) => o.km < p.km)) return "أقرب";
  const rating = o.rating;
  if (rating != null && others.every((p) => rating > (p.rating ?? 0))) return "أعلى تقييم";
  if (others.every((p) => o.cost < p.cost)) return "أرخص";
  return null;
}

type Pin = { lat: number | null; lng: number | null; place_id: string | null };
/** Latitude first, then longitude, as plain Western digits. */
const at = (p: LatLng) => `${Number(p.lat)},${Number(p.lng)}`;
const onEarth = (s: Pin): s is Pin & LatLng =>
  s.lat !== null && s.lng !== null && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)) && Math.abs(Number(s.lat)) <= 90 && Math.abs(Number(s.lng)) <= 180;

/**
 * Google Maps directions through every stop, in order, each from its own saved place.
 * With no origin, Google starts from where the user is right now.
 */
export function tripMapsUrl(origin: LatLng | null, stops: Pin[]): string {
  const pins = stops.filter(onEarth);
  const last = pins[pins.length - 1];
  if (!last) return "https://www.google.com/maps";
  const way = pins.slice(0, -1);
  const params = [`api=1`, ...(origin ? [`origin=${at(origin)}`] : []), `destination=${at(last)}`];
  if (last.place_id) params.push(`destination_place_id=${last.place_id}`);
  if (way.length > 0) {
    params.push(`waypoints=${encodeURIComponent(way.map(at).join("|"))}`);
    if (way.every((w) => w.place_id)) params.push(`waypoint_place_ids=${encodeURIComponent(way.map((w) => w.place_id).join("|"))}`);
  }
  return `https://www.google.com/maps/dir/?${params.join("&")}&travelmode=driving`;
}

/** Google Maps directions to one stop from wherever the user is. */
export function stopMapsUrl(stop: Pin & { name: string }): string {
  if (!onEarth(stop)) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.name)}`;
  const id = stop.place_id ? `&destination_place_id=${stop.place_id}` : "";
  return `https://www.google.com/maps/dir/?api=1&destination=${at(stop)}${id}&travelmode=driving`;
}
