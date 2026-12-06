import "leaflet/dist/leaflet.css";

import { useEffect, useRef } from "react";

import type { LatLng } from "@/lib/planner";

/** Tap the map to drop the home pin. Loads the map library in the browser only. */
export function MapPicker({ value, onChange }: { value: LatLng; onChange: (v: LatLng) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef(value);
  const report = useRef(onChange);
  report.current = onChange;

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    import("leaflet").then((L) => {
      if (cancelled || !box.current) return;
      const at: [number, number] = [start.current.lat, start.current.lng];
      const map = L.map(box.current).setView(at, 13);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 18,
      }).addTo(map);
      const pin = L.circleMarker(at, { radius: 11, weight: 4, fillOpacity: 1, className: "home-pin" }).addTo(map);
      map.on("click", (e) => {
        pin.setLatLng(e.latlng);
        report.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      // The sheet slides in, so measure again once it has settled.
      const timer = setTimeout(() => map.invalidateSize(), 350);
      cleanup = () => {
        clearTimeout(timer);
        map.remove();
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={box}
      dir="ltr"
      role="application"
      aria-label="خريطة، اضغط عليها عشان تحط دبوس البيت"
      className="h-[320px] w-full overflow-hidden rounded-[20px] border-[1.5px] border-card-border"
    />
  );
}
