// Everyday places around the home, for the Home screen. Pure functions.
import type { NearPlace } from "./route-plan";

const WEEK = 7 * 24 * 60;

/** Whether a place is open at a moment, from its weekly hours; null when the hours are unknown. */
export function openAt(hours: NearPlace["hours"], at: Date): boolean | null {
  if (!hours) return null;
  const now = at.getDay() * 1440 + at.getHours() * 60 + at.getMinutes();
  return hours.some(([from, to]) => (now >= from && now < to) || (now + WEEK >= from && now + WEEK < to));
}

/** The nearest places that are open now, taking turns between the kinds so the list is not all cafés. */
export function pickNearby(places: NearPlace[], at: Date, count: number): NearPlace[] {
  const open = places.filter((p) => openAt(p.hours, at) === true).sort((a, b) => a.km - b.km);
  const byKind = new Map<string, NearPlace[]>();
  for (const p of open) byKind.set(p.cat, [...(byKind.get(p.cat) ?? []), p]);
  const out: NearPlace[] = [];
  for (let round = 0; out.length < count && round < open.length; round++) {
    for (const list of byKind.values()) {
      const p = list[round];
      if (p && out.length < count) out.push(p);
    }
  }
  return out;
}

/** What tapping "+" writes into the request for a place. */
export const requestFor = (p: Pick<NearPlace, "cat" | "name">) =>
  `${{ coffee: "قهوة", supermarket: "مقاضي", pharmacy: "أغراض الصيدلية", bakery: "مخبوزات" }[p.cat]} من ${p.name}`;

/** A general tip for the time of day. */
export function tipFor(hour: number): string {
  if (hour >= 6 && hour < 12) return "الصبح الشوارع أروق، وقت حلو تخلّص فيه مشاويرك";
  if (hour >= 12 && hour < 16) return "أغلب المحلات تفتح بعد العصر، جهّز مشاويرك من الحين";
  if (hour >= 16 && hour < 20) return "المحلات فاتحة الحين، بس احسب حساب زحمة المغرب";
  if (hour >= 20 && hour < 24) return "الزحمة أخف الحين، وقت حلو للمشاوير";
  return "الوقت متأخر وأغلب المحلات مقفّلة، اكتب مشاويرك وجهّزها لبكرة";
}
