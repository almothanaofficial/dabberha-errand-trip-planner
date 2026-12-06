import { Home } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { toAr } from "@/lib/format";
import { loadGoogleMaps, MAP_STYLE, onMapsRefused } from "@/lib/google-maps";
import type { Cat, LatLng } from "@/lib/planner";
import { cn } from "@/lib/utils";

import { CAT_ICONS } from "./ui";

export interface MapPin extends LatLng {
  id: string;
  /** omitted for the home pin */
  cat?: Cat;
  /** stop number shown on the pin */
  number?: number;
  active?: boolean;
  title: string;
}

// Brand colours as hex: the map draws on a canvas, where CSS variables are not available.
const LIME = "#B4E058";
const INK = "#0E271B";
const GREEN = "#214836";
const CATS_WITH_ICONS = Object.keys(CAT_ICONS) as Cat[];

function pinSvg(icon: string, pin: MapPin) {
  const inner = icon.replace(/currentColor/g, pin.cat ? INK : GREEN);
  const body = pin.cat
    ? `${pin.active ? `<circle r="23" fill="${LIME}" opacity="0.32"/>` : ""}<circle r="15" fill="${LIME}" stroke="#173A2B" stroke-width="2.5"/><g transform="translate(-8 -8)">${inner}</g>${
        pin.number !== undefined
          ? `<circle cx="12" cy="-12" r="8" fill="#fff"/><text x="12" y="-8.4" text-anchor="middle" font-size="10" font-weight="700" font-family="sans-serif" fill="${INK}">${toAr(pin.number)}</text>`
          : ""
      }`
    : `<circle r="14" fill="#fff" stroke="${GREEN}" stroke-width="2"/><g transform="translate(-8 -8)">${inner}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="-26 -26 52 52">${body}</svg>`;
}

/**
 * A real Google Map in the brand's dark green: lime road line, lime pins with the category icon and stop number,
 * the home pin, and (on a trip) the live position. Shows `fallback` when Google Maps cannot load.
 */
export function GoogleMap({
  pins,
  legs = [],
  currentLeg,
  dotted = false,
  me,
  focus,
  padding = 48,
  free = false,
  onPin,
  className,
  label,
  fallback,
}: {
  pins: MapPin[];
  /** the road line per leg, in trip order */
  legs?: LatLng[][];
  /** the leg being driven: earlier legs fade, later ones are dotted. Omit to draw the whole route solid. */
  currentLeg?: number | undefined;
  /** the legs are straight stand-ins, not the real road */
  dotted?: boolean;
  me?: LatLng | null;
  /** what to keep in view; everything when omitted */
  focus?: LatLng[] | undefined;
  padding?: number | google.maps.Padding;
  /** one-finger panning (a full-screen map); otherwise the page scrolls and two fingers move the map */
  free?: boolean;
  onPin?: (id: string) => void;
  className?: string;
  label: string;
  fallback?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const icons = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const drawn = useRef<{ setMap: (m: google.maps.Map | null) => void }[]>([]);
  const dot = useRef<google.maps.Marker | null>(null);
  const tap = useRef(onPin);
  tap.current = onPin;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    const off = onMapsRefused(() => setFailed(true));
    loadGoogleMaps()
      .then((maps) => {
        if (gone || !box.current) return;
        map.current = new maps.Map(box.current, {
          center: { lat: 24.7136, lng: 46.6753 },
          zoom: 12,
          styles: MAP_STYLE,
          backgroundColor: "#1d4333",
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: free ? "greedy" : "cooperative",
          keyboardShortcuts: false,
        });
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      off();
      drawn.current.forEach((d) => d.setMap(null));
      dot.current?.setMap(null);
      map.current = null;
    };
    // The map is created once; later changes are drawn by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shape = JSON.stringify([pins, legs.map((l) => [l.length, l[0], l[l.length - 1]]), currentLeg, dotted]);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    drawn.current.forEach((d) => d.setMap(null));
    drawn.current = [];
    const dots = (weight: number) => ({
      strokeOpacity: 0,
      icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: LIME, scale: weight }, offset: "0", repeat: "14px" }],
    });
    legs.forEach((path, i) => {
      if (path.length < 2) return;
      const state = dotted ? "later" : currentLeg === undefined || i === currentLeg ? "now" : i < currentLeg ? "done" : "later";
      if (state === "now") drawn.current.push(new google.maps.Polyline({ map: m, path, strokeColor: LIME, strokeOpacity: 0.22, strokeWeight: 14, zIndex: 1 }));
      drawn.current.push(
        new google.maps.Polyline({
          map: m,
          path,
          zIndex: state === "now" ? 3 : 2,
          ...(state === "later" ? dots(3) : { strokeColor: LIME, strokeOpacity: state === "done" ? 0.4 : 1, strokeWeight: 5 }),
        }),
      );
    });
    for (const pin of pins) {
      const svg = icons.current?.querySelector(`[data-icon="${pin.cat ?? "home"}"]`)?.innerHTML ?? "";
      const marker = new google.maps.Marker({
        map: m,
        position: { lat: pin.lat, lng: pin.lng },
        title: pin.title,
        zIndex: pin.active ? 30 : pin.cat ? 20 : 10,
        icon: {
          url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(pinSvg(svg, pin))}`,
          scaledSize: new google.maps.Size(52, 52),
          anchor: new google.maps.Point(26, 26),
        },
      });
      marker.addListener("click", () => tap.current?.(pin.id));
      drawn.current.push(marker);
    }
    // `shape` stands for the pins and legs, which are new arrays on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, shape]);

  // Keep everything (or the part in focus) in view whenever it changes.
  const view = JSON.stringify(focus ?? [pins.map((p) => [p.lat, p.lng]), legs.map((l) => l.length)]);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const points = focus ?? [...pins, ...legs.flat()];
    const first = points[0];
    if (!first) return;
    if (points.length === 1) {
      m.setCenter(first);
      m.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    m.fitBounds(bounds, padding);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, view]);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    if (!me) {
      dot.current?.setMap(null);
      dot.current = null;
      return;
    }
    if (!dot.current) {
      dot.current = new google.maps.Marker({
        map: m,
        zIndex: 40,
        title: "موقعك الحين",
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#3B82F6", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 },
      });
    }
    dot.current.setPosition(me);
  }, [ready, me?.lat, me?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed && fallback) return <>{fallback}</>;
  return (
    <div className={cn("relative overflow-hidden bg-map", className)}>
      <div ref={box} dir="ltr" role="application" aria-label={label} className="absolute inset-0" />
      {/* The icons Google's pins are drawn from. */}
      <div ref={icons} hidden>
        <span data-icon="home">
          <Home width={16} height={16} />
        </span>
        {CATS_WITH_ICONS.map((cat) => {
          const Icon = CAT_ICONS[cat];
          return (
            <span key={cat} data-icon={cat}>
              <Icon width={16} height={16} />
            </span>
          );
        })}
      </div>
    </div>
  );
}
