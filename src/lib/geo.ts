// Drawing real coordinates on the app's own map. Pure functions.
import type { LatLng } from "./planner";

/** Decodes Google's encoded polyline format. */
export function decodePolyline(encoded: string): LatLng[] {
  const out: LatLng[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(i++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && i < encoded.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    lat += next();
    lng += next();
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}

/** Keeps at most `max` points, always including the ends. */
export function thin<T>(list: T[], max: number): T[] {
  if (list.length <= max) return list;
  const step = (list.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => list[Math.round(i * step)]).filter((v): v is T => v !== undefined);
}

export interface Box {
  w: number;
  h: number;
  pad: { top: number; right: number; bottom: number; left: number };
}

/** A function that places coordinates inside the box, north up, keeping proportions and fitting every given point. */
export function fitter(all: LatLng[], box: Box): (p: LatLng) => { x: number; y: number } {
  const lats = all.map((p) => p.lat);
  const lngs = all.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const squeeze = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLng - minLng) * squeeze, 1e-4);
  const spanY = Math.max(maxLat - minLat, 1e-4);
  const innerW = box.w - box.pad.left - box.pad.right;
  const innerH = box.h - box.pad.top - box.pad.bottom;
  const scale = Math.min(innerW / spanX, innerH / spanY);
  const offX = box.pad.left + (innerW - spanX * scale) / 2;
  const offY = box.pad.top + (innerH - spanY * scale) / 2;
  return (p) => ({
    x: Math.round((offX + (p.lng - minLng) * squeeze * scale) * 10) / 10,
    y: Math.round((offY + (maxLat - p.lat) * scale) * 10) / 10,
  });
}
