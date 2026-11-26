import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Crosshair,
  Navigation,
  Radio,
  Satellite,
  ShieldAlert,
  Wind,
  Thermometer,
  CloudRain,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Globe,
  MapPin,
  Layers,
  Check,
  Play,
  Pause,
  Compass,
} from "lucide-react";
import { toast } from "sonner";
import { CITY, STATUS_VAR, statusFromDepth, type LatLng } from "@/lib/data";
import {
  useMapStyle,
  useTraffic,
  useRadar,
  useStorms,
  setMapStyle as saveMapStyle,
  setTrafficEnabled as saveTrafficEnabled,
  setRadarEnabled as saveRadarEnabled,
  setStormsEnabled as saveStormsEnabled,
  getMapEngine,
  getZoomEarthUrl,
  getGoogleMapsUrl,
  getGoogleStreetViewUrl,
  MAP_STYLES,
  type MapStyle,
} from "@/lib/map-settings";
import { useRealtimeWeather, useActiveStorms, type ActiveStorm } from "@/lib/realtime-weather-service";
import { ZoomEarthModal } from "@/components/ZoomEarthModal";
import type { FloodMapProps, MapMarker } from "./types";

// Standard reliable color hex codes for Leaflet SVG rendering
const COLOR_MAP: Record<string, string> = {
  safe: "#10b981", // vibrant emerald
  caution: "#eab308", // amber
  risk: "#f97316", // vivid orange
  danger: "#ef4444", // high-contrast red
  flood: "#0ea5e9", // sky blue water
  primary: "#3b82f6", // blue
  corridor: "#8b5cf6", // purple
};

function getRoadStatus(depth: number, threshold?: number) {
  if (threshold) {
    if (depth > threshold) return "danger";
    if (depth > threshold * 0.7) return "risk";
    if (depth > threshold * 0.35) return "caution";
    return "safe";
  }
  return statusFromDepth(depth);
}

function resolveColor(c: string): string {
  if (c.startsWith("#") || c.startsWith("rgb")) return c;
  if (c.includes("safe")) return COLOR_MAP.safe;
  if (c.includes("caution")) return COLOR_MAP.caution;
  if (c.includes("risk")) return COLOR_MAP.risk;
  if (c.includes("danger")) return COLOR_MAP.danger;
  if (c.includes("flood")) return COLOR_MAP.flood;
  if (c.includes("primary")) return COLOR_MAP.primary;
  return "#0284c7";
}

function escapeHtml(str: string) {
  return str.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m] || m);
}

// Generate rich, crisp SVG marker icons for real map features
function createSvgMarkerIcon(kind: string, active = false) {
  const size = active ? 36 : 28;
  const half = size / 2;

  let bg = "#0284c7";
  let border = "#ffffff";
  let svgPath = "";

  switch (kind) {
    case "hospital":
      bg = "#dc2626"; // Red
      svgPath = `<path d="M12 6v12M6 12h12" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>`;
      break;
    case "shelter":
      bg = "#059669"; // Emerald
      svgPath = `<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1H4a1 1 0 01-1-1z" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 21V12h6v9" fill="none" stroke="#ffffff" stroke-width="2.2"/>`;
      break;
    case "cctv":
      bg = "#2563eb"; // Blue
      svgPath = `<path d="M15 10l5-3v10l-5-3M4 8h11a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case "drone":
    case "incident":
      bg = "#ea580c"; // Deep Amber / Hazard
      svgPath = `<path d="M12 3l9 16H3z" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 9v4M12 16h.01" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>`;
      break;
    case "fire":
      bg = "#e11d48"; // Rose Red
      svgPath = `<path d="M12 3c0 4.5-5 6-5 10a5 5 0 0010 0c0-4-5-5.5-5-10z" fill="#ffffff"/>`;
      break;
    case "team":
      bg = "#0ea5e9"; // Cyan Rescue
      svgPath = `<path d="M12 3s8 3 8 9c0 6-8 9-8 9s-8-3-8-9c0-6 8-9 8-9z" fill="none" stroke="#ffffff" stroke-width="2.2"/><path d="M9 12l2 2 4-4" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case "report":
      bg = "#f59e0b"; // Warning Orange
      svgPath = `<circle cx="12" cy="12" r="8" fill="none" stroke="#ffffff" stroke-width="2.2"/><path d="M12 8v5M12 16h.01" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>`;
      break;
    case "start":
      bg = "#10b981";
      svgPath = `<text x="12" y="16" font-size="12" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="sans-serif">A</text>`;
      break;
    case "destination":
      bg = "#ef4444";
      svgPath = `<text x="12" y="16" font-size="12" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="sans-serif">B</text>`;
      break;
    case "vehicle":
      bg = "#3b82f6";
      svgPath = `<path d="M5 16l1-4h12l1 4M6 12V8a2 2 0 012-2h8a2 2 0 012 2v4" fill="none" stroke="#ffffff" stroke-width="2"/><circle cx="7.5" cy="16.5" r="1.5" fill="#ffffff"/><circle cx="16.5" cy="16.5" r="1.5" fill="#ffffff"/>`;
      break;
    case "cyclone":
    case "storm":
      bg = "#dc2626"; // Crimson alert for tropical cyclones
      svgPath = `<path d="M12 2a10 10 0 1010 10A10 10 0 0012 2zm0 18a8 8 0 118-8 8 8 0 01-8 8z" fill="none" stroke="#ffffff" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="#ffffff"/><path d="M12 5a7 7 0 017 7" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>`;
      break;
    case "custom":
    case "search":
    default:
      bg = "#8b5cf6"; // Violet pin
      svgPath = `<path d="M12 3a6 6 0 00-6 6c0 4.5 6 12 6 12s6-7.5 6-12a6 6 0 00-6-6z" fill="none" stroke="#ffffff" stroke-width="2.2"/><circle cx="12" cy="9" r="2.5" fill="#ffffff"/>`;
      break;
  }

  const ringGlow = active ? `box-shadow: 0 0 0 4px ${bg}66, 0 8px 16px rgba(0,0,0,0.4); transform: scale(1.1);` : "box-shadow: 0 4px 10px rgba(0,0,0,0.3);";

  return L.divIcon({
    className: "aquaroute-map-marker",
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
    html: `
      <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2px solid ${border};display:flex;align-items:center;justify-content:center;transition:all 0.2s ease;${ringGlow}">
        <svg viewBox="0 0 24 24" width="${size - 10}" height="${size - 10}" style="display:block;">
          ${svgPath}
        </svg>
      </div>
    `,
  });
}

function userGpsIcon() {
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:100%;height:100%;border-radius:9999px;background:#38bdf8;opacity:0.6;animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>
        <span style="width:16px;height:16px;border-radius:9999px;background:#0284c7;border:3px solid #ffffff;box-shadow:0 0 10px rgba(2,132,199,0.9);"></span>
      </div>
    `,
  });
}

function createCycloneEyeIcon(category = "Severe Cyclonic Storm") {
  return L.divIcon({
    className: "zoomearth-cyclone-eye",
    iconSize: [46, 46],
    iconAnchor: [23, 23],
    popupAnchor: [0, -23],
    html: `
      <div style="position:relative; width:46px; height:46px; display:flex; align-items:center; justify-content:center;">
        <div style="position:absolute; inset:0; border-radius:9999px; background:rgba(239,68,68,0.35); animation:ping 2s cubic-bezier(0,0,0.2,1) infinite;"></div>
        <div style="position:relative; width:36px; height:36px; border-radius:9999px; background:#ea580c; border:2.5px solid #ffffff; box-shadow:0 0 16px rgba(234,88,12,0.8); display:flex; align-items:center; justify-content:center;">
          <svg viewBox="0 0 24 24" width="22" height="22" style="animation:spin 5s linear infinite;">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14.93V19h-2v-2.07c-2.84-.48-5-2.94-5-5.93 0-.34.03-.67.08-1h2.05c-.08.32-.13.65-.13 1 0 2.21 1.79 4 4 4s4-1.79 4-4c0-.35-.05-.68-.13-1h2.05c.05.33.08.66.08 1 0 2.99-2.16 5.45-5 5.93z" fill="#ffffff"/>
            <circle cx="12" cy="12" r="3.2" fill="#ffffff"/>
          </svg>
        </div>
      </div>
    `,
  });
}

function createTrackWaypointIcon(color: string, isForecast = false) {
  return L.divIcon({
    className: "zoomearth-track-node",
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -8],
    html: `
      <div style="width:14px; height:14px; border-radius:9999px; background:${color}; border:2px solid #ffffff; box-shadow:0 2px 6px rgba(0,0,0,0.6); ${isForecast ? 'opacity:0.85; border-style:dashed;' : ''}"></div>
    `,
  });
}

function createBaseTileLayer(style: MapStyle): L.Layer {
  switch (style) {
    case "zoomearth-live": {
      // ZoomEarth Live Satellite: Dark atmospheric night base + NASA VIIRS Night Lights
      const darkBase = L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        {
          subdomains: "abcd",
          maxZoom: 20,
          attribution: "🛰️ ZoomEarth Live Satellite • NASA Earthdata • EUMETSAT",
        },
      );
      const nasaNight = L.tileLayer(
        "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png",
        {
          maxZoom: 8,
          opacity: 0.88,
          zIndex: 2,
        },
      );
      return L.layerGroup([darkBase, nasaNight]);
    }
    case "weather-radar":
      return L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png",
        {
          subdomains: "abcd",
          maxZoom: 20,
          attribution: "📡 ZoomEarth Live Doppler Radar • RainViewer",
        },
      );
    case "weather-precip":
      return L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        {
          subdomains: "abcd",
          maxZoom: 20,
          attribution: "🌧️ ZoomEarth Storm & Rain Dynamics",
        },
      );
    case "zoomearth-wind":
      return L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        {
          subdomains: "abcd",
          maxZoom: 20,
          attribution: "💨 ZoomEarth Wind Velocity & Pressure Isobars",
        },
      );
    case "google-roadmap":
      return L.tileLayer("https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
        subdomains: ["0", "1", "2", "3"],
        maxZoom: 20,
        attribution: "Map data © Google Maps (Roadmap)",
      });
    case "google-satellite":
      return L.tileLayer("https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
        subdomains: ["0", "1", "2", "3"],
        maxZoom: 20,
        attribution: "Imagery © Google Maps (Satellite)",
      });
    case "google-hybrid":
      return L.tileLayer("https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
        subdomains: ["0", "1", "2", "3"],
        maxZoom: 20,
        attribution: "Map data © Google Maps (Hybrid)",
      });
    case "google-terrain":
      return L.tileLayer("https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}", {
        subdomains: ["0", "1", "2", "3"],
        maxZoom: 20,
        attribution: "Terrain © Google Maps (Terrain)",
      });
    case "carto-dark":
      return L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        {
          subdomains: "abcd",
          maxZoom: 20,
          attribution: "© OpenStreetMap contributors © CARTO (Dark Matter)",
        },
      );
    case "esri-satellite":
      return L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution: "Tiles © Esri, Maxar, Earthstar Geographics",
        },
      );
    case "osm":
    default:
      return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
        className: "dark-tiles",
        maxZoom: 19,
      });
  }
}

export default function FloodMapImpl(p: FloodMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const baseTileLayer = useRef<L.Layer | null>(null);
  const trafficTileLayer = useRef<L.TileLayer | null>(null);
  const radarTileLayer = useRef<L.TileLayer | null>(null);
  const gpsLayer = useRef<L.LayerGroup | null>(null);
  const stormsLayer = useRef<L.LayerGroup | null>(null);

  // Keep references to markers and roads for programmatic popup opening
  const itemLayers = useRef<Map<string, L.Layer>>(new Map());

  const globalStyle = useMapStyle();
  const globalTraffic = useTraffic();
  const globalRadar = useRadar();
  const globalStorms = useStorms();

  const activeStyle = p.mapStyle ?? globalStyle;
  const activeTraffic = p.showTraffic ?? globalTraffic;
  const activeRadar = p.showRadar ?? globalRadar;
  const activeStorms = globalStorms;

  const { weather: liveWeather } = useRealtimeWeather();
  const { storms } = useActiveStorms();
  const [showWeatherDetails, setShowWeatherDetails] = useState(false);
  const [zoomEarthModalOpen, setZoomEarthModalOpen] = useState(false);

  const [locating, setLocating] = useState(false);
  const [gpsPos, setGpsPos] = useState<LatLng | null>(null);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [radarTimestamp, setRadarTimestamp] = useState<string | null>(null);
  const [radarFrames, setRadarFrames] = useState<{ time: number; path: string; label: string }[]>([]);
  const [radarFrameIndex, setRadarFrameIndex] = useState<number>(-1);
  const [radarPlaying, setRadarPlaying] = useState<boolean>(false);
  const radarHost = useRef<string>("https://tilecache.rainviewer.com");
  const radarInterval = useRef<any>(null);

  const activeEngine = getMapEngine(activeStyle);
  const currentStyleOption = MAP_STYLES.find((s) => s.id === activeStyle);

  const cb = useRef(p);
  cb.current = p;

  // Initialize Map
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      zoomControl: false,
      attributionControl: true,
    }).setView(p.center ?? CITY.center, p.zoom ?? 13);

    L.control.zoom({ position: "bottomright" }).addTo(m);

    // Initial base layer
    const base = createBaseTileLayer(activeStyle);
    base.addTo(m);
    baseTileLayer.current = base;

    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    gpsLayer.current = L.layerGroup().addTo(m);
    stormsLayer.current = L.layerGroup().addTo(m);

    m.on("click", (e) => {
      cb.current.onMapClick?.([e.latlng.lat, e.latlng.lng]);
    });

    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);

    return () => {
      ro.disconnect();
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Active Tropical Storms, Cyclones and Trajectories onto Map (ZoomEarth API & Track Visualizer)
  useEffect(() => {
    const sl = stormsLayer.current;
    if (!sl) return;
    sl.clearLayers();

    if (!activeStorms || storms.length === 0) return;

    storms.forEach((storm) => {
      // 1. If storm has a multi-point trajectory (e.g. Cyclone Fengal matching Zoom Earth)
      if (storm.track && storm.track.length > 0) {
        const observedCoords: LatLng[] = [];
        const forecastCoords: LatLng[] = [];

        storm.track.forEach((pt) => {
          if (pt.isForecast) {
            forecastCoords.push(pt.coordinates);
          } else {
            observedCoords.push(pt.coordinates);
          }

          // Place waypoint marker
          const wpMarker = L.marker(pt.coordinates, {
            icon: createTrackWaypointIcon(pt.color, pt.isForecast),
          });
          const wpPopup = `
            <div style="font-family: system-ui, sans-serif; padding: 10px; min-width: 190px;">
              <div style="font-size: 10px; font-weight: 800; color: ${pt.color}; text-transform: uppercase;">
                ${pt.isForecast ? "Forecast Position" : "Observed Track"}
              </div>
              <div style="font-weight: 700; font-size: 13px; margin: 3px 0;">${escapeHtml(pt.stage)}</div>
              <div style="font-size: 11px; color: #64748b; margin-bottom: 6px;">📅 ${escapeHtml(pt.time)}</div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 11px; background: #f1f5f9; padding: 6px; border-radius: 4px;">
                <div><strong>Wind:</strong> ${pt.windSpeedKts} kts</div>
                <div><strong>Press:</strong> ${pt.pressureMb} hPa</div>
              </div>
            </div>
          `;
          wpMarker.bindTooltip(`${pt.stage} • ${pt.time}`, { direction: "top", offset: [0, -8] });
          wpMarker.bindPopup(wpPopup, { className: "aquaroute-popup" });
          sl.addLayer(wpMarker);
        });

        // Draw observed path line (solid vibrant orange/amber)
        if (observedCoords.length > 1) {
          const obsPoly = L.polyline(observedCoords, {
            color: "#f97316",
            weight: 3.5,
            opacity: 0.95,
          });
          sl.addLayer(obsPoly);
        }

        // Draw forecast path line (dashed purple trajectory)
        if (forecastCoords.length > 0 && observedCoords.length > 0) {
          const forecastPath = [observedCoords[observedCoords.length - 1], ...forecastCoords];
          const fcastPoly = L.polyline(forecastPath, {
            color: "#8b5cf6",
            weight: 3.5,
            opacity: 0.9,
            dashArray: "6 6",
          });
          sl.addLayer(fcastPoly);
        }
      }

      // 2. Active Storm Center Eye & Telemetry Ring
      const stormIcon = createCycloneEyeIcon(storm.category);
      const marker = L.marker(storm.coordinates, { icon: stormIcon });

      // Add wind radius warning circles (45km inner hurricane core, 140km outer storm envelope)
      const galeCircle = L.circle(storm.coordinates, {
        radius: 140000,
        color: "#f97316",
        fillColor: "#f97316",
        fillOpacity: 0.08,
        weight: 1.5,
        dashArray: "4 4",
      });
      const coreCircle = L.circle(storm.coordinates, {
        radius: 45000,
        color: "#ef4444",
        fillColor: "#ef4444",
        fillOpacity: 0.16,
        weight: 2,
      });
      sl.addLayer(galeCircle);
      sl.addLayer(coreCircle);

      const popupHtml = `
        <div style="font-family: system-ui, sans-serif; padding: 12px; min-width: 240px;">
          <div style="display:flex; align-items:center; gap:6px; margin-bottom: 6px;">
            <span style="display:inline-block; width:10px; height:10px; border-radius:9999px; background:#ef4444; animation:pulse 1.5s infinite;"></span>
            <span style="font-weight: 800; font-size: 12px; color: #ef4444; text-transform: uppercase;">
              ${escapeHtml(storm.category)}
            </span>
          </div>
          <div style="font-weight: 800; font-size: 15px; margin-bottom: 4px; color: currentColor;">
            🌀 ${escapeHtml(storm.name)}
          </div>
          <div style="font-size: 11px; color: #64748b; margin-bottom: 8px;">
            📍 ${escapeHtml(storm.place)}
          </div>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 11px; margin-bottom: 10px; background: color-mix(in oklab, currentColor 10%, transparent); padding: 8px; border-radius: 6px; border: 1px solid var(--border);">
            <div><strong>Max Winds:</strong> ${storm.windSpeedKts ? `${storm.windSpeedKts} kts` : "65 kts"}</div>
            <div><strong>Barometer:</strong> ${storm.pressureMb ? `${storm.pressureMb} hPa` : "988 hPa"}</div>
          </div>
          <a href="${getZoomEarthUrl(storm.coordinates[0], storm.coordinates[1], 6)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex; align-items:center; justify-content:center; gap:4px; width:100%; padding: 7px 10px; background: #dc2626; color: white; border-radius: 6px; font-size: 11px; font-weight: 600; text-decoration: none;">
            Track on ZoomEarth Live Radar ↗
          </a>
        </div>
      `;

      marker.bindPopup(popupHtml, { className: "aquaroute-popup" });
      sl.addLayer(marker);
    });
  }, [activeStorms, storms]);

  // Update Base Tile Layer
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (baseTileLayer.current) {
      m.removeLayer(baseTileLayer.current);
    }
    const newBase = createBaseTileLayer(activeStyle);
    newBase.addTo(m);
    baseTileLayer.current = newBase;
  }, [activeStyle]);

  // Update Google Live Traffic Layer (Only on Google maps engine or when explicitly toggled)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const isGoogle = activeStyle.startsWith("google");
    if (activeTraffic && isGoogle) {
      if (!trafficTileLayer.current) {
        trafficTileLayer.current = L.tileLayer(
          "https://mt{s}.google.com/vt/lyrs=h,traffic&x={x}&y={y}&z={z}",
          {
            subdomains: ["0", "1", "2", "3"],
            maxZoom: 20,
            opacity: 0.85,
            zIndex: 400,
          },
        );
      }
      if (!m.hasLayer(trafficTileLayer.current)) {
        trafficTileLayer.current.addTo(m);
      }
    } else if (trafficTileLayer.current && m.hasLayer(trafficTileLayer.current)) {
      m.removeLayer(trafficTileLayer.current);
    }
  }, [activeTraffic, activeStyle]);

  // Fetch Live RainViewer Doppler Radar with dynamic timestamps and frame sequence
  useEffect(() => {
    const m = map.current;
    if (!m) return;

    const shouldEnableRadar = activeRadar;

    if (!shouldEnableRadar) {
      if (radarTileLayer.current && m.hasLayer(radarTileLayer.current)) {
        m.removeLayer(radarTileLayer.current);
      }
      setRadarPlaying(false);
      return;
    }

    let isSubscribed = true;

    async function loadLiveRadar() {
      try {
        const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        if (!res.ok) throw new Error("Radar API failed");
        const data = await res.json();
        if (!isSubscribed || !map.current) return;

        radarHost.current = data.host || "https://tilecache.rainviewer.com";
        const past = data.radar?.past || [];
        if (past.length > 0) {
          const recentFrames = past.slice(-6).map((item: any, idx: number, arr: any[]) => {
            const isLatest = idx === arr.length - 1;
            const diffMins = Math.max(0, Math.round((Date.now() - item.time * 1000) / 60000));
            return {
              time: item.time,
              path: item.path,
              label: isLatest ? "LIVE" : `-${diffMins}m`,
            };
          });

          setRadarFrames(recentFrames);
          setRadarFrameIndex(recentFrames.length - 1);

          const latest = recentFrames[recentFrames.length - 1];
          const tileUrl = `${radarHost.current}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`;

          if (radarTileLayer.current && map.current.hasLayer(radarTileLayer.current)) {
            map.current.removeLayer(radarTileLayer.current);
          }

          const radarLayer = L.tileLayer(tileUrl, {
            opacity: 0.68,
            maxZoom: 20,
            zIndex: 410,
            attribution: "Radar © RainViewer · ZoomEarth Live",
          });

          radarLayer.addTo(map.current);
          radarTileLayer.current = radarLayer;

          const date = new Date(latest.time * 1000);
          setRadarTimestamp(date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        }
      } catch (err) {
        console.warn("Falling back to standard radar tile:", err);
        if (!isSubscribed || !map.current) return;
        if (!radarTileLayer.current) {
          radarTileLayer.current = L.tileLayer(
            "https://tilecache.rainviewer.com/v2/radar/nowcast_0/256/{z}/{x}/{y}/2/1_1.png",
            {
              opacity: 0.6,
              maxZoom: 18,
              zIndex: 410,
              attribution: "Radar © RainViewer",
            },
          );
        }
        if (!map.current.hasLayer(radarTileLayer.current)) {
          radarTileLayer.current.addTo(map.current);
        }
      }
    }

    loadLiveRadar();

    return () => {
      isSubscribed = false;
    };
  }, [activeRadar, activeStyle]);

  // Handle Radar playback loop
  useEffect(() => {
    if (!radarPlaying || radarFrames.length === 0) {
      if (radarInterval.current) clearInterval(radarInterval.current);
      return;
    }

    radarInterval.current = setInterval(() => {
      setRadarFrameIndex((prev) => {
        const next = (prev + 1) % radarFrames.length;
        const target = radarFrames[next];
        if (target && map.current) {
          const tileUrl = `${radarHost.current}${target.path}/256/{z}/{x}/{y}/2/1_1.png`;
          if (radarTileLayer.current && map.current.hasLayer(radarTileLayer.current)) {
            map.current.removeLayer(radarTileLayer.current);
          }
          const layer = L.tileLayer(tileUrl, {
            opacity: 0.68,
            maxZoom: 20,
            zIndex: 410,
            attribution: "Radar © RainViewer · ZoomEarth Live",
          });
          layer.addTo(map.current);
          radarTileLayer.current = layer;
          const d = new Date(target.time * 1000);
          setRadarTimestamp(d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        }
        return next;
      });
    }, 1200);

    return () => {
      if (radarInterval.current) clearInterval(radarInterval.current);
    };
  }, [radarPlaying, radarFrames]);

  // Switch radar frame manually
  const switchRadarFrame = (idx: number) => {
    if (!radarFrames[idx] || !map.current) return;
    setRadarFrameIndex(idx);
    const target = radarFrames[idx];
    const tileUrl = `${radarHost.current}${target.path}/256/{z}/{x}/{y}/2/1_1.png`;
    if (radarTileLayer.current && map.current.hasLayer(radarTileLayer.current)) {
      map.current.removeLayer(radarTileLayer.current);
    }
    const layer = L.tileLayer(tileUrl, {
      opacity: 0.68,
      maxZoom: 20,
      zIndex: 410,
      attribution: "Radar © RainViewer · ZoomEarth Live",
    });
    layer.addTo(map.current);
    radarTileLayer.current = layer;
    const d = new Date(target.time * 1000);
    setRadarTimestamp(d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  };

  // Update center when changed from outside
  useEffect(() => {
    if (p.center && map.current) {
      map.current.flyTo(p.center, p.zoom ?? map.current.getZoom(), { duration: 0.8 });
    }
  }, [p.center?.[0], p.center?.[1], p.zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  // Render Features, Roads, Markers, Emergency Corridors & Interactive Popups
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    itemLayers.current.clear();

    const depthOffset = p.depthOffset ?? 0;
    const vehicleTh = p.vehicleThreshold;

    // 1. Water Depth Radius Circles
    if (p.showDepth) {
      p.roads?.forEach((r) => {
        const d = Math.max(0, r.depth + depthOffset);
        if (d < 100) return;
        L.circle(r.path[1], {
          radius: 140 + d * 0.45,
          stroke: false,
          fillColor: COLOR_MAP.flood,
          fillOpacity: Math.min(0.48, d / 1400),
        }).addTo(g);
      });
    }

    // 2. Monitored Road Polylines
    p.roads?.forEach((r) => {
      const d = Math.max(0, r.depth + depthOffset);
      const st = getRoadStatus(d, vehicleTh);
      const active = p.selectedId === r.id;
      const roadColor = COLOR_MAP[st] || "#0284c7";

      const line = L.polyline(r.path, {
        color: roadColor,
        weight: active ? 10 : 6,
        opacity: 0.95,
      });

      // Hover Tooltip
      line.bindTooltip(`${r.name} · ${d} mm depth (${st.toUpperCase()})`, {
        sticky: true,
      });

      // Rich Interactive Popup
      const statusLabel =
        st === "danger"
          ? "IMPASSABLE / CLOSED"
          : st === "risk"
            ? "HIGH RISK"
            : st === "caution"
              ? "PASSABLE WITH CAUTION"
              : "PASSABLE / SAFE";

      const statusBadgeBg =
        st === "danger"
          ? "bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/40"
          : st === "risk"
            ? "bg-orange-500/20 text-orange-600 dark:text-orange-400 border-orange-500/40"
            : st === "caution"
              ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/40"
              : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40";

      const midPos = r.path[1] || r.path[0];
      const googleMapsUrl = getGoogleMapsUrl(midPos[0], midPos[1]);
      const streetViewUrl = getGoogleStreetViewUrl(midPos[0], midPos[1]);

      const popupContent = `
        <div style="padding: 12px; font-family: system-ui, sans-serif; min-width: 240px; max-width: 300px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
            <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b;">${escapeHtml(r.zone)} Zone</span>
            <span class="${statusBadgeBg}" style="font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; border-width: 1px;">
              ${statusLabel}
            </span>
          </div>
          <h3 style="font-size: 14px; font-weight: 700; margin: 0 0 6px 0; color: currentColor;">${escapeHtml(r.name)}</h3>
          <div style="font-size: 12px; line-height: 1.6; margin-bottom: 10px; border-top: 1px solid rgba(148,163,184,0.2); padding-top: 6px;">
            <div>Water Depth: <strong>${d} mm</strong></div>
            <div>Source: <span style="color: #64748b;">${escapeHtml(r.source)} (${escapeHtml(r.verified)})</span></div>
            ${
              r.hazards && r.hazards.length
                ? `<div style="color: #ea580c; font-weight: 600; margin-top: 4px;">⚠️ Hazards: ${escapeHtml(r.hazards.join(", "))}</div>`
                : ""
            }
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 11px;">
            <a href="/plan?to=${encodeURIComponent(r.name)}&toLat=${midPos[0]}&toLng=${midPos[1]}" style="background: #0284c7; color: #ffffff; text-align: center; padding: 6px 4px; border-radius: 4px; text-decoration: none; font-weight: 600;">Safe Route</a>
            <a href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer" style="border: 1px solid #cbd5e1; text-align: center; padding: 6px 4px; border-radius: 4px; text-decoration: none; font-weight: 600; color: currentColor;">Google Maps</a>
          </div>
        </div>
      `;

      line.bindPopup(popupContent, { className: "aquaroute-popup" });
      line.on("click", () => {
        cb.current.onSelect?.({ kind: "road", id: r.id });
      });

      line.addTo(g);
      itemLayers.current.set(`road-${r.id}`, line);
    });

    // 3. Emergency Evacuation Corridors & Planned Routes
    p.routes?.forEach((rt) => {
      const color = resolveColor(rt.color);
      const isCorridor = String(rt.id).startsWith("EM-");

      const line = L.polyline(rt.path, {
        color,
        weight: rt.active ? 8 : isCorridor ? 6 : 5,
        opacity: rt.active ? 1 : 0.85,
        dashArray: isCorridor ? "8 6" : rt.active ? undefined : "6 8",
      });

      const label = rt.name || (isCorridor ? "Emergency Evacuation Corridor" : `Route #${rt.id}`);
      line.bindTooltip(label, { sticky: true });

      const midPt = rt.path[Math.floor(rt.path.length / 2)] || rt.path[0];
      const popupContent = `
        <div style="padding: 12px; font-family: system-ui, sans-serif; min-width: 220px;">
          <div style="font-size: 10px; font-weight: 800; color: #8b5cf6; text-transform: uppercase;">Emergency Corridor</div>
          <h3 style="font-size: 13px; font-weight: 700; margin: 4px 0 8px 0;">${escapeHtml(label)}</h3>
          <p style="font-size: 11px; color: #64748b; margin-bottom: 8px;">Designated flood-safe arterial corridor monitored for priority evacuation and emergency logistics.</p>
          <a href="/plan?to=${encodeURIComponent(label)}&toLat=${midPt[0]}&toLng=${midPt[1]}" style="display: block; background: #8b5cf6; color: #ffffff; text-align: center; padding: 6px; border-radius: 4px; font-size: 11px; font-weight: 600; text-decoration: none;">Route Along Corridor</a>
        </div>
      `;
      line.bindPopup(popupContent, { className: "aquaroute-popup" });

      line.on("click", () => cb.current.onSelect?.({ kind: "route", id: String(rt.id) }));
      line.addTo(g);
      itemLayers.current.set(`route-${rt.id}`, line);
    });

    // 4. Point of Interest & Hazard Markers
    p.markers?.forEach((mk) => {
      const active = p.selectedId === mk.id;
      const marker = L.marker(mk.pos as LatLng, {
        icon: createSvgMarkerIcon(mk.kind, active),
      });

      marker.bindTooltip(mk.label, { direction: "top", offset: [0, -14] });

      const googleMapsUrl = getGoogleMapsUrl(mk.pos[0], mk.pos[1]);
      const streetViewUrl = getGoogleStreetViewUrl(mk.pos[0], mk.pos[1]);

      const kindName =
        mk.kind === "hospital"
          ? "Emergency Hospital"
          : mk.kind === "shelter"
            ? "Relief Shelter"
            : mk.kind === "cctv"
              ? "CCTV Traffic Camera"
              : mk.kind === "drone" || mk.kind === "incident"
                ? "Active Flood Hazard"
                : mk.kind === "team"
                  ? "Rescue Team"
                  : mk.kind === "fire"
                    ? "Fire Station"
                    : mk.kind === "start"
                      ? "Starting Point"
                      : mk.kind === "destination"
                        ? "Destination"
                        : "Location Point";

      const popupContent = `
        <div style="padding: 12px; font-family: system-ui, sans-serif; min-width: 220px; max-width: 280px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 4px;">
            ${kindName}
          </div>
          <h3 style="font-size: 14px; font-weight: 700; margin: 0 0 6px 0; color: currentColor;">${escapeHtml(mk.label)}</h3>
          ${
            mk.info
              ? `<div style="font-size: 12px; color: #0284c7; font-weight: 600; margin-bottom: 8px;">${escapeHtml(mk.info)}</div>`
              : ""
          }
          <div style="font-size: 11px; color: #64748b; margin-bottom: 10px;">
            Coordinates: ${mk.pos[0].toFixed(4)}, ${mk.pos[1].toFixed(4)}
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 11px;">
            <a href="/plan?to=${encodeURIComponent(mk.label)}&toLat=${mk.pos[0]}&toLng=${mk.pos[1]}" style="background: #0284c7; color: #ffffff; text-align: center; padding: 6px 4px; border-radius: 4px; text-decoration: none; font-weight: 600;">Safe Route</a>
            <a href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer" style="border: 1px solid #cbd5e1; text-align: center; padding: 6px 4px; border-radius: 4px; text-decoration: none; font-weight: 600; color: currentColor;">Google Maps</a>
          </div>
        </div>
      `;

      marker.bindPopup(popupContent, { className: "aquaroute-popup" });
      marker.on("click", () => cb.current.onSelect?.({ kind: mk.kind, id: mk.id }));

      marker.addTo(g);
      itemLayers.current.set(`marker-${mk.id}`, marker);
    });
  }, [p.roads, p.markers, p.routes, p.selectedId, p.showDepth, p.depthOffset, p.vehicleThreshold]);

  // Open popup and pan when an item is selected from outside
  useEffect(() => {
    if (!p.selectedId || !map.current) return;
    const roadLayer = itemLayers.current.get(`road-${p.selectedId}`);
    const markerLayer = itemLayers.current.get(`marker-${p.selectedId}`);
    const target = markerLayer || roadLayer;

    if (target && "openPopup" in target) {
      (target as L.Marker | L.Polyline).openPopup();
    }
  }, [p.selectedId]);

  // Handle GPS Locate Me action
  function handleLocateMe() {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const userPos: LatLng = [pos.coords.latitude, pos.coords.longitude];
        setGpsPos(userPos);
        cb.current.onUserLocationChange?.(userPos);

        const m = map.current;
        const g = gpsLayer.current;
        if (m && g) {
          g.clearLayers();
          L.circle(userPos, {
            radius: Math.max(30, pos.coords.accuracy),
            color: "#0284c7",
            fillColor: "#38bdf8",
            fillOpacity: 0.25,
            weight: 2,
          }).addTo(g);

          const gpsMarker = L.marker(userPos, { icon: userGpsIcon() });
          gpsMarker.bindTooltip("You are here (Live GPS)");
          gpsMarker.bindPopup(
            `
            <div style="padding: 10px; font-family: system-ui, sans-serif; font-size: 12px;">
              <strong>Live GPS Position</strong>
              <div style="color: #64748b; margin-top: 4px;">Lat: ${userPos[0].toFixed(5)}, Lng: ${userPos[1].toFixed(5)}</div>
              <div style="margin-top: 6px;"><a href="/plan?from=My%20Location&fromLat=${userPos[0]}&fromLng=${userPos[1]}" style="color: #0284c7; font-weight: 600; text-decoration: underline;">Plan Safe Route from here</a></div>
            </div>
            `,
            { className: "aquaroute-popup" },
          );
          gpsMarker.addTo(g);

          m.flyTo(userPos, 15, { duration: 1 });
        }
        toast.success(`Live GPS located (${userPos[0].toFixed(4)}, ${userPos[1].toFixed(4)})`);
      },
      (err) => {
        setLocating(false);
        toast.error(`GPS Error: ${err.message || "Could not retrieve location"}`);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const showControls = p.showControls !== false;

  return (
    <div className="relative h-full w-full overflow-hidden isolate z-0">
      <div ref={el} className="h-full w-full" role="application" aria-label="Flood map" />

      {/* Floating Map Controls HUD */}
      {showControls && (
        <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[calc(100vw-5rem)] flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-background/95 p-1.5 shadow-xl backdrop-blur-md">
          {/* Dual Engine Switcher: Zoom Earth Realtime vs Google Maps */}
          <div className="flex items-center rounded-lg bg-muted/80 p-0.5 border border-border">
            <button
              type="button"
              onClick={() => {
                saveMapStyle("zoomearth-live");
                saveRadarEnabled(true);
                saveStormsEnabled(true);
                toast.success("Switched to ZoomEarth Realtime Map Engine");
              }}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition ${
                activeStyle.startsWith("zoomearth") || activeStyle.startsWith("weather")
                  ? "bg-flood text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Activate ZoomEarth Real-time Satellite, Animated Radar & Cyclone Tracker"
            >
              <Globe className="size-3.5" />
              <span>Zoom Earth</span>
              <span className="rounded bg-white/20 px-1 py-0.2 text-[9px] font-black uppercase">Live</span>
            </button>

            <button
              type="button"
              onClick={() => {
                saveMapStyle("google-roadmap");
                saveTrafficEnabled(true);
                toast.success("Switched to Google Maps (Roadmap)");
              }}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition ${
                activeStyle.startsWith("google")
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Activate Google Maps Streets & Vector Topography"
            >
              <MapPin className="size-3.5" />
              <span>Google Map</span>
            </button>
          </div>

          {/* Exact Map Version Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLayerMenu((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-border/90 bg-card px-2.5 py-1 text-xs font-semibold shadow-sm transition hover:bg-muted"
              title="Choose Exact Map Version & Provider"
            >
              <Layers className="size-3.5 text-primary" />
              <span className="max-w-[125px] sm:max-w-[150px] truncate">{currentStyleOption?.label ?? "Map Version"}</span>
              <ChevronDown className="size-3 text-muted-foreground" />
            </button>

            {showLayerMenu && (
              <div className="absolute left-0 top-full mt-1.5 w-80 max-h-[75vh] overflow-y-auto rounded-xl border border-border bg-popover/98 p-2 shadow-2xl backdrop-blur-md z-30 space-y-2">
                {/* Category 1: ZoomEarth Realtime Map */}
                <div>
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-flood">
                    <span className="flex items-center gap-1">
                      <Globe className="size-3" /> ZoomEarth Realtime Suite
                    </span>
                    <span className="rounded bg-flood/20 px-1.5 py-0.2 text-[9px] text-flood">REALTIME</span>
                  </div>
                  <div className="space-y-0.5">
                    {MAP_STYLES.filter((s) => s.category === "ZoomEarth Realtime Map").map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          saveMapStyle(st.id);
                          setShowLayerMenu(false);
                          toast.success(`Switched to ${st.label}`);
                        }}
                        className={`flex w-full items-start justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          activeStyle === st.id
                            ? "bg-flood text-white font-semibold"
                            : "hover:bg-muted text-foreground"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-medium">
                            {st.label}
                            {st.badge && (
                              <span
                                className={`rounded px-1 py-0.2 text-[8px] font-bold ${
                                  activeStyle === st.id ? "bg-white/20 text-white" : "bg-flood/10 text-flood"
                                }`}
                              >
                                {st.badge}
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10px] line-clamp-1 ${
                              activeStyle === st.id ? "text-white/80" : "text-muted-foreground"
                            }`}
                          >
                            {st.description}
                          </div>
                        </div>
                        {activeStyle === st.id && <Check className="size-4 shrink-0 mt-0.5" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category 2: Google Maps Suite */}
                <div className="border-t pt-1.5">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <span className="flex items-center gap-1">
                      <MapPin className="size-3" /> Google Maps Suite
                    </span>
                    <span className="rounded bg-primary/20 px-1.5 py-0.2 text-[9px] text-primary">GOOGLE</span>
                  </div>
                  <div className="space-y-0.5">
                    {MAP_STYLES.filter((s) => s.category === "Google Maps").map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          saveMapStyle(st.id);
                          setShowLayerMenu(false);
                          toast.success(`Switched to ${st.label}`);
                        }}
                        className={`flex w-full items-start justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          activeStyle === st.id
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "hover:bg-muted text-foreground"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-medium">
                            {st.label}
                            {st.badge && (
                              <span
                                className={`rounded px-1 py-0.2 text-[8px] font-bold ${
                                  activeStyle === st.id ? "bg-white/20 text-white" : "bg-primary/10 text-primary"
                                }`}
                              >
                                {st.badge}
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10px] line-clamp-1 ${
                              activeStyle === st.id ? "text-primary-foreground/80" : "text-muted-foreground"
                            }`}
                          >
                            {st.description}
                          </div>
                        </div>
                        {activeStyle === st.id && <Check className="size-4 shrink-0 mt-0.5" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category 3: GIS Cartography & Night Modes */}
                <div className="border-t pt-1.5">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Compass className="size-3" /> GIS &amp; Satellite Cartography
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.2 text-[9px]">GIS</span>
                  </div>
                  <div className="space-y-0.5">
                    {MAP_STYLES.filter(
                      (s) => s.category === "GIS Cartography" || s.category === "Satellite Imagery",
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          saveMapStyle(st.id);
                          setShowLayerMenu(false);
                          toast.success(`Switched to ${st.label}`);
                        }}
                        className={`flex w-full items-start justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          activeStyle === st.id
                            ? "bg-foreground text-background font-semibold"
                            : "hover:bg-muted text-foreground"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-medium">
                            {st.label}
                            {st.badge && (
                              <span className="rounded px-1 py-0.2 text-[8px] font-bold bg-muted text-muted-foreground">
                                {st.badge}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] line-clamp-1 text-muted-foreground">
                            {st.description}
                          </div>
                        </div>
                        {activeStyle === st.id && <Check className="size-4 shrink-0 mt-0.5" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t pt-1">
                  <a
                    href={getZoomEarthUrl(CITY.center[0], CITY.center[1], 6)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-flood hover:bg-flood/10 font-semibold transition"
                  >
                    <span>ZoomEarth Satellite &amp; Storms</span>
                    <ExternalLink className="size-3" />
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="h-4 w-px bg-border hidden sm:block" />

          {/* Live Google Traffic Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !activeTraffic;
              saveTrafficEnabled(next);
              toast.info(`Live Google Traffic: ${next ? "ON" : "OFF"}`);
            }}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              activeTraffic ? "bg-safe/20 text-safe border border-safe/40" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Toggle Live Google Traffic Flow"
          >
            <Radio className={`size-3.5 ${activeTraffic ? "animate-pulse" : ""}`} />
            <span>Traffic</span>
          </button>

          {/* Rain Radar Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !activeRadar;
              saveRadarEnabled(next);
              toast.info(`Rain Doppler Radar: ${next ? "ON" : "OFF"}`);
            }}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              activeRadar ? "bg-primary/20 text-primary border border-primary/40" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Toggle Live Weather Rain Radar Overlay"
          >
            <ShieldAlert className="size-3.5" />
            <span>Radar</span>
          </button>

          {/* Active Tropical Storms & Cyclones Toggle (ZoomEarth API) */}
          <button
            type="button"
            onClick={() => {
              const next = !activeStorms;
              saveStormsEnabled(next);
              toast.info(`ZoomEarth Storm Tracking: ${next ? "ON" : "OFF"}`);
            }}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              activeStorms ? "bg-danger/20 text-danger border border-danger/40" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Toggle Live Tropical Cyclone & Storm Tracker (ZoomEarth)"
          >
            <Wind className={`size-3.5 ${activeStorms ? "animate-pulse" : ""}`} />
            <span>Storms ({storms.length})</span>
          </button>

          {/* ZoomEarth Live View Modal Launcher */}
          <button
            type="button"
            onClick={() => setZoomEarthModalOpen(true)}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-flood bg-flood/10 hover:bg-flood/20 border border-flood/30 transition"
            title="Open ZoomEarth Interactive Satellite, Storms & Radar Telemetry"
          >
            <Satellite className="size-3.5 text-flood animate-pulse" />
            <span className="hidden sm:inline">ZoomEarth Console</span>
          </button>

          <div className="h-4 w-px bg-border hidden sm:block" />

          {/* GPS Locate Me Button */}
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              gpsPos ? "bg-sky-500/20 text-sky-400" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Locate my real-time GPS position"
          >
            <Crosshair className={`size-3.5 ${locating ? "animate-spin text-primary" : ""}`} />
            <span>{locating ? "Locating..." : "My GPS"}</span>
          </button>

          {/* Recenter City Button */}
          <button
            type="button"
            onClick={() => {
              map.current?.flyTo(CITY.center, 13, { duration: 0.8 });
            }}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted"
            title="Reset to City Center"
          >
            <Navigation className="size-3.5" />
            <span>City Center</span>
          </button>
        </div>
      )}

      {/* ZoomEarth Real-time Rain Doppler Radar Animation Timeline Controller */}
      {activeRadar && radarFrames.length > 0 && (
        <div className="pointer-events-auto absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-xl border border-border/80 bg-background/95 px-3 py-2 shadow-2xl backdrop-blur-md">
          {/* Play / Pause button */}
          <button
            type="button"
            onClick={() => setRadarPlaying((v) => !v)}
            className={`flex size-7 items-center justify-center rounded-lg border transition ${
              radarPlaying
                ? "bg-flood text-white border-flood shadow-sm"
                : "bg-surface hover:bg-muted text-foreground border-border"
            }`}
            title={radarPlaying ? "Pause radar loop" : "Play animated radar loop"}
          >
            {radarPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5 fill-current ml-0.5" />}
          </button>

          {/* Frame Buttons */}
          <div className="flex items-center gap-1">
            {radarFrames.map((frame, idx) => (
              <button
                key={frame.time}
                type="button"
                onClick={() => {
                  setRadarPlaying(false);
                  switchRadarFrame(idx);
                }}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                  radarFrameIndex === idx
                    ? "bg-flood text-white shadow-sm"
                    : "bg-surface/80 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                title={`Radar observation ${new Date(frame.time * 1000).toLocaleTimeString()}`}
              >
                {frame.label}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-border" />

          {/* Live Timestamp & Ping */}
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-foreground">
            <span className="size-2 rounded-full bg-flood animate-ping" />
            <span>Doppler {radarTimestamp}</span>
          </div>
        </div>
      )}

      {/* Real-time Weather Telemetry Pill (Open-Meteo & ZoomEarth Telemetry) */}
      {liveWeather && (
        <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => setShowWeatherDetails((v) => !v)}
            className="flex items-center gap-2 rounded-lg border border-border/80 bg-background/90 px-3 py-1.5 shadow-lg backdrop-blur text-xs font-semibold transition hover:bg-background"
            title="Real-time Meteorological Flood & Storm Telemetry"
          >
            <div className="flex items-center gap-1 text-primary">
              <Thermometer className="size-3.5" />
              <span>{liveWeather.temperature}°C</span>
            </div>
            <div className="h-3 w-px bg-border" />
            <div className="flex items-center gap-1 text-flood">
              <CloudRain className="size-3.5" />
              <span>{liveWeather.precipitationRate} mm/h</span>
            </div>
            <div className="h-3 w-px bg-border" />
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                liveWeather.floodRiskLevel === "Extreme" || liveWeather.floodRiskLevel === "Severe"
                  ? "bg-danger/20 text-danger"
                  : liveWeather.floodRiskLevel === "Moderate"
                    ? "bg-caution/20 text-caution"
                    : "bg-safe/20 text-safe"
              }`}
            >
              {liveWeather.floodRiskLevel} Risk
            </span>
            {showWeatherDetails ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
          </button>

          {/* Expanded Weather Breakdown */}
          {showWeatherDetails && (
            <div className="w-64 rounded-lg border border-border bg-card p-3 shadow-xl backdrop-blur text-xs space-y-2 animate-in fade-in-50 zoom-in-95">
              <div className="flex items-center justify-between border-b pb-1 font-bold">
                <span className="flex items-center gap-1.5 text-primary">
                  <Wind className="size-3.5" /> Live Atmosphere
                </span>
                <span className="text-[10px] text-muted-foreground">{liveWeather.lastUpdated}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded bg-muted/50 p-1.5">
                  <div className="text-muted-foreground text-[10px]">Condition</div>
                  <div className="font-semibold truncate">{liveWeather.weatherCondition}</div>
                </div>
                <div className="rounded bg-muted/50 p-1.5">
                  <div className="text-muted-foreground text-[10px]">Wind Velocity</div>
                  <div className="font-semibold">{liveWeather.windSpeed} km/h {liveWeather.windCompass}</div>
                </div>
                <div className="rounded bg-muted/50 p-1.5">
                  <div className="text-muted-foreground text-[10px]">Humidity</div>
                  <div className="font-semibold">{liveWeather.humidity}%</div>
                </div>
                <div className="rounded bg-muted/50 p-1.5">
                  <div className="text-muted-foreground text-[10px]">Barometer</div>
                  <div className="font-semibold">{liveWeather.surfacePressure} hPa</div>
                </div>
              </div>
              <a
                href={getZoomEarthUrl(CITY.center[0], CITY.center[1], 6)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition"
              >
                <ExternalLink className="size-3" /> Open in ZoomEarth Satellite &amp; Storms
              </a>
            </div>
          )}
        </div>
      )}

      {/* ZoomEarth Interactive Live Modal View */}
      <ZoomEarthModal
        open={zoomEarthModalOpen}
        onOpenChange={setZoomEarthModalOpen}
        center={p.center ?? CITY.center}
      />
    </div>
  );
}
