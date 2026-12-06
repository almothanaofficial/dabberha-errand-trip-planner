/// <reference types="google.maps" />
// Loads the Google Maps JavaScript API once, in the browser only. Call it from an effect, never during render.

type MapsWindow = Window & { __dabberhaMapsReady?: () => void; gm_authFailure?: () => void };

let loading: Promise<typeof google.maps> | null = null;
let authFailed = false;
const failureListeners = new Set<() => void>();

export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const key = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;
    const channel = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"] as string | undefined;
    if (!key) {
      reject(new Error("Google Maps browser key is missing"));
      return;
    }
    const w = window as MapsWindow;
    w.__dabberhaMapsReady = () => resolve(google.maps);
    // Google calls this when the key is refused for this site.
    w.gm_authFailure = () => {
      authFailed = true;
      failureListeners.forEach((fn) => fn());
    };
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=__dabberhaMapsReady&language=ar&region=SA${channel ? `&channel=${channel}` : ""}`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error("Google Maps failed to load"));
    };
    document.head.append(script);
  });
  return loading;
}

/** Runs the callback if Google refuses the key (now or later). Returns the unsubscribe. */
export function onMapsRefused(fn: () => void): () => void {
  if (authFailed) fn();
  failureListeners.add(fn);
  return () => failureListeners.delete(fn);
}

/** A muted dark-green map that matches the brand; shops and transit are hidden so our own pins stand out. */
export const MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1d4333" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#a9c2b3" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#173a2b" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#2b5a45" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#214836" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2f614b" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#35705a" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#3f7d64" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1a3d2e" }] },
  { featureType: "road.local", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#143226" }] },
];
