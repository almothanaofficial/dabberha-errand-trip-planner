import { distanceKm, normalize, type LatLng } from "@/lib/planner";

export const CITIES = ["الرياض", "جدة", "مكة", "المدينة", "الدمام", "الخبر", "أبها", "تبوك"];

/** Riyadh neighbourhoods with approximate centres, for turning typed text into a location. */
export const NEIGHBOURHOODS: (LatLng & { name: string })[] = [
  { name: "النرجس", lat: 24.833, lng: 46.68 },
  { name: "الياسمين", lat: 24.8227, lng: 46.6419 },
  { name: "الملقا", lat: 24.807, lng: 46.6113 },
  { name: "الصحافة", lat: 24.8009, lng: 46.6347 },
  { name: "العقيق", lat: 24.7745, lng: 46.6268 },
  { name: "حطين", lat: 24.7676, lng: 46.5951 },
  { name: "النخيل", lat: 24.743, lng: 46.617 },
  { name: "الربيع", lat: 24.796, lng: 46.659 },
  { name: "الندى", lat: 24.803, lng: 46.679 },
  { name: "الوادي", lat: 24.789, lng: 46.693 },
  { name: "المروج", lat: 24.756, lng: 46.662 },
  { name: "قرطبة", lat: 24.815, lng: 46.733 },
  { name: "المونسية", lat: 24.823, lng: 46.773 },
  { name: "اليرموك", lat: 24.799, lng: 46.781 },
  { name: "الروضة", lat: 24.735, lng: 46.77 },
  { name: "العليا", lat: 24.696, lng: 46.683 },
  { name: "السليمانية", lat: 24.702, lng: 46.702 },
  { name: "الملز", lat: 24.665, lng: 46.731 },
];

export function findNeighbourhood(text: string) {
  const t = normalize(text);
  if (!t) return null;
  return NEIGHBOURHOODS.find((n) => t.includes(normalize(n.name)) || t.includes(normalize(n.name).replace(/^ال/, ""))) ?? null;
}

export function nearestNeighbourhood(p: LatLng) {
  return [...NEIGHBOURHOODS].sort((a, b) => distanceKm(p, a) - distanceKm(p, b))[0] ?? null;
}
