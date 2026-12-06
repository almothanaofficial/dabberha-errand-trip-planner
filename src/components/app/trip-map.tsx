import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { planOf, type Trip } from "@/lib/db";
import { decodePolyline } from "@/lib/geo";
import { asCat, type LatLng } from "@/lib/planner";
import { routeLines } from "@/lib/trip.functions";

import { GoogleMap, type MapPin } from "./google-map";
import { MapArt, routeGeometry } from "./map-art";

/**
 * The trip on a real map: the start, the numbered stops and the road between them.
 * With `step` (the stop being driven to) the current leg stands out and the device's position is shown.
 */
export function TripMap({ trip, step, className, padding }: { trip: Trip; step?: number; className?: string; padding?: number | google.maps.Padding }) {
  const fetchLines = useServerFn(routeLines);
  const origin: LatLng | null = trip.origin_lat !== null && trip.origin_lng !== null ? { lat: trip.origin_lat, lng: trip.origin_lng } : null;
  const stops = trip.trip_stops.flatMap((s) => (s.lat !== null && s.lng !== null ? [{ ...s, lat: s.lat, lng: s.lng }] : []));
  const saved = planOf(trip)?.legs ?? null;
  const fits = (legs: string[] | null | undefined): legs is string[] => !!legs && legs.length === stops.length + 1;
  // After an edit the saved road line no longer matches the order, so the line (only) is fetched again, once per order.
  const stale = !!origin && stops.length > 0 && !fits(saved);
  const fresh = useQuery({
    queryKey: ["legs", origin?.lat, origin?.lng, stops.map((s) => s.place_id ?? `${s.lat},${s.lng}`)],
    queryFn: () => fetchLines({ data: { origin: origin ?? { lat: 0, lng: 0 }, stops: stops.map((s) => ({ lat: s.lat, lng: s.lng })) } }),
    enabled: stale,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const encoded = fits(saved) ? saved : fits(fresh.data?.legs) ? fresh.data.legs : null;

  const live = step !== undefined;
  const [me, setMe] = useState<LatLng | null>(null);
  useEffect(() => {
    if (!live || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setMe(null),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [live]);

  const start = origin ?? stops[0] ?? null;
  if (!start) return null;
  const route: LatLng[] = [start, ...stops, start];
  const legs = encoded ? encoded.map(decodePolyline) : route.slice(0, -1).flatMap((from, i) => (route[i + 1] ? [[from, route[i + 1] as LatLng]] : []));
  const pins: MapPin[] = [
    ...(origin ? [{ id: "home", lat: origin.lat, lng: origin.lng, title: "بدايتك" }] : []),
    ...stops.map((s, i) => ({ id: s.id, lat: s.lat, lng: s.lng, cat: asCat(s.category), number: i + 1, active: step === i, title: s.name })),
  ];
  const target = step !== undefined ? stops[step] : undefined;
  const from = step !== undefined ? route[step] : undefined;
  const focus = target && from ? [...(legs[step ?? 0] ?? [from, target]), ...(me ? [me] : [])] : undefined;
  const art = routeGeometry(origin, trip.trip_stops, encoded, { w: 400, h: live ? 860 : 270, pad: live ? { top: 130, right: 70, bottom: 440, left: 70 } : { top: 44, right: 40, bottom: 34, left: 40 } });

  return (
    <GoogleMap
      label="خريطة مسار المشوار"
      pins={pins}
      legs={legs}
      currentLeg={step}
      dotted={!encoded}
      me={me}
      focus={focus}
      free={live}
      {...(padding !== undefined ? { padding } : {})}
      {...(className ? { className } : {})}
      fallback={
        <MapArt
          h={live ? 860 : 270}
          points={art.points}
          legs={art.legs}
          fill
          {...(step !== undefined ? { solidUntil: step + 1, active: step + 1 } : {})}
          {...(className ? { className } : {})}
        />
      }
    />
  );
}
