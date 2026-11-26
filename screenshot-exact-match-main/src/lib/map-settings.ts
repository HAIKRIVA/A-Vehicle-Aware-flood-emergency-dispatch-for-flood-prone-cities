import { useSyncExternalStore } from "react";

export type MapStyle =
  | "zoomearth-live"
  | "weather-radar"
  | "weather-precip"
  | "zoomearth-wind"
  | "google-roadmap"
  | "google-satellite"
  | "google-hybrid"
  | "google-terrain"
  | "esri-satellite"
  | "carto-dark"
  | "osm";

export type MapEngine = "zoomearth" | "google" | "gis";

export interface MapStyleOption {
  id: MapStyle;
  label: string;
  engine: MapEngine;
  category: "ZoomEarth Realtime Map" | "Google Maps" | "Satellite Imagery" | "GIS Cartography";
  description: string;
  badge?: string;
}

export const MAP_STYLES: MapStyleOption[] = [
  // ─── ZoomEarth Realtime Suite ──────────────────────────────
  {
    id: "zoomearth-live",
    label: "ZoomEarth Live Satellite",
    engine: "zoomearth",
    category: "ZoomEarth Realtime Map",
    badge: "REALTIME",
    description: "Live Earth satellite cloud cover, real-time storms & atmospheric dynamics",
  },
  {
    id: "weather-radar",
    label: "ZoomEarth Live Rain Radar",
    engine: "zoomearth",
    category: "ZoomEarth Realtime Map",
    badge: "DOPPLER",
    description: "Live animated Doppler precipitation radar frames via RainViewer",
  },
  {
    id: "weather-precip",
    label: "ZoomEarth Storm & Rain Dynamics",
    engine: "zoomearth",
    category: "ZoomEarth Realtime Map",
    badge: "PRECIP",
    description: "Real-time rainfall accumulation, cloud reflectivity & storm trajectory",
  },
  {
    id: "zoomearth-wind",
    label: "ZoomEarth Wind & Pressure",
    engine: "zoomearth",
    category: "ZoomEarth Realtime Map",
    badge: "ISOBARS",
    description: "Atmospheric wind vectors, surface gusts & barometric isobars",
  },

  // ─── Google Maps Suite ─────────────────────────────────────
  {
    id: "google-roadmap",
    label: "Google Roadmap",
    engine: "google",
    category: "Google Maps",
    badge: "STREETS",
    description: "Official Google Maps vector streets, road networks & topography",
  },
  {
    id: "google-satellite",
    label: "Google Satellite",
    engine: "google",
    category: "Google Maps",
    badge: "AERIAL",
    description: "Photographic high-resolution satellite imagery directly from Google",
  },
  {
    id: "google-hybrid",
    label: "Google Hybrid",
    engine: "google",
    category: "Google Maps",
    badge: "HYBRID",
    description: "Google satellite photographic imagery with crisp road labels & street names",
  },
  {
    id: "google-terrain",
    label: "Google Terrain",
    engine: "google",
    category: "Google Maps",
    badge: "RELIEF",
    description: "Physical elevation contours, mountains, drainage basins & terrain",
  },

  // ─── GIS & Specialized Cartography ─────────────────────────
  {
    id: "carto-dark",
    label: "Carto Dark Matter",
    engine: "gis",
    category: "GIS Cartography",
    badge: "NIGHT",
    description: "High-contrast dark-mode vector cartography for night tactical ops",
  },
  {
    id: "esri-satellite",
    label: "Esri World Imagery",
    engine: "gis",
    category: "Satellite Imagery",
    badge: "ESRI",
    description: "High-precision global aerial photography & Maxar satellite tiles",
  },
  {
    id: "osm",
    label: "OpenStreetMap Standard",
    engine: "gis",
    category: "GIS Cartography",
    badge: "OPEN",
    description: "Open-source collaborative community base map",
  },
];

const STYLE_KEY = "aquaroute-map-style";
const TRAFFIC_KEY = "aquaroute-map-traffic";
const RADAR_KEY = "aquaroute-map-radar";
const STORMS_KEY = "aquaroute-map-storms";
const WEATHER_HUD_KEY = "aquaroute-map-weather-hud";

let currentStyle: MapStyle = "carto-light";
let currentTraffic = false;
let currentRadar = false;
let currentStorms = false;
let currentWeatherHud = false;

// Initialize from storage on browser
if (typeof window !== "undefined") {
  try {
    const s = localStorage.getItem(STYLE_KEY) as MapStyle;
    if (s && MAP_STYLES.some((m) => m.id === s)) {
      currentStyle = s;
    } else {
      currentStyle = "carto-light";
    }
    const t = localStorage.getItem(TRAFFIC_KEY);
    if (t !== null) currentTraffic = t === "true";
    const r = localStorage.getItem(RADAR_KEY);
    if (r !== null) currentRadar = r === "true";
    const st = localStorage.getItem(STORMS_KEY);
    if (st !== null) currentStorms = st === "true";
    const wh = localStorage.getItem(WEATHER_HUD_KEY);
    if (wh !== null) currentWeatherHud = wh === "true";
  } catch {
    // storage unavailable
  }
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export function getMapEngine(style: MapStyle): MapEngine {
  const match = MAP_STYLES.find((s) => s.id === style);
  return match?.engine ?? "zoomearth";
}

export function getMapStyle(): MapStyle {
  return currentStyle;
}

export function setMapStyle(style: MapStyle) {
  currentStyle = style;
  try {
    localStorage.setItem(STYLE_KEY, style);
  } catch {}
  notify();
}

export function getTrafficEnabled(): boolean {
  return currentTraffic;
}

export function setTrafficEnabled(enabled: boolean) {
  currentTraffic = enabled;
  try {
    localStorage.setItem(TRAFFIC_KEY, String(enabled));
  } catch {}
  notify();
}

export function getRadarEnabled(): boolean {
  return currentRadar;
}

export function setRadarEnabled(enabled: boolean) {
  currentRadar = enabled;
  try {
    localStorage.setItem(RADAR_KEY, String(enabled));
  } catch {}
  notify();
}

export function getStormsEnabled(): boolean {
  return currentStorms;
}

export function setStormsEnabled(enabled: boolean) {
  currentStorms = enabled;
  try {
    localStorage.setItem(STORMS_KEY, String(enabled));
  } catch {}
  notify();
}

export function getWeatherHudEnabled(): boolean {
  return currentWeatherHud;
}

export function setWeatherHudEnabled(enabled: boolean) {
  currentWeatherHud = enabled;
  try {
    localStorage.setItem(WEATHER_HUD_KEY, String(enabled));
  } catch {}
  notify();
}

export function useMapStyle(): MapStyle {
  return useSyncExternalStore(subscribe, getMapStyle, () => "carto-light" as MapStyle);
}

export function useTraffic(): boolean {
  return useSyncExternalStore(subscribe, getTrafficEnabled, () => false);
}

export function useRadar(): boolean {
  return useSyncExternalStore(subscribe, getRadarEnabled, () => false);
}

export function useStorms(): boolean {
  return useSyncExternalStore(subscribe, getStormsEnabled, () => false);
}

export function useWeatherHud(): boolean {
  return useSyncExternalStore(subscribe, getWeatherHudEnabled, () => false);
}

/**
 * Direct launch link to Google Maps
 */
export function getGoogleMapsUrl(lat: number, lng: number, zoom = 15): string {
  return `https://www.google.com/maps/@${lat},${lng},${zoom}z`;
}

/**
 * Direct launch link to Google Maps Turn-by-Turn Navigation
 */
export function getGoogleDirectionsWithCoords(
  origin: [number, number],
  destination: [number, number]
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin[0]},${origin[1]}&destination=${destination[0]},${destination[1]}&travelmode=driving`;
}

/**
 * Direct launch link to Google Street View
 */
export function getGoogleStreetViewUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
}

/**
 * Direct launch link to ZoomEarth Live Satellite & Weather Tracker
 */
export function getZoomEarthUrl(lat: number, lng: number, zoom = 6, layer = "precipitation"): string {
  return `https://zoom.earth/maps/${layer}/#view=${lat},${lng},${zoom}z/overlays=radar,wind`;
}
