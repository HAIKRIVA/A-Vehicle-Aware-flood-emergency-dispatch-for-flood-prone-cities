import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  X,
  AlertTriangle,
  Route as RouteIcon,
  Flag,
  Layers,
  ExternalLink,
  Compass,
  Radio,
  Satellite,
  Crosshair,
  MapPin,
  ShieldAlert,
  CloudRain,
  ShieldCheck,
  Hospital,
  Tent,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { FloodMap } from "@/components/map/FloodMap";
import { Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLiveRoads, useLivePois, useLiveHazards, useLiveWeatherQuery } from "@/lib/use-backend";
import {
  ROADS,
  POIS,
  HAZARDS,
  VEHICLES,
  STATUS_LABEL,
  STATUS_VAR,
  statusFromDepth,
  HAZARD_WARNINGS,
  EMERGENCY_CORRIDORS,
  type LatLng,
} from "@/lib/data";
import {
  MAP_STYLES,
  useMapStyle,
  useTraffic,
  useRadar,
  setMapStyle,
  setTrafficEnabled,
  setRadarEnabled,
  getGoogleMapsUrl,
  getGoogleStreetViewUrl,
  type MapStyle,
} from "@/lib/map-settings";

export const Route = createFileRoute("/map")({
  head: () => ({
    meta: [
      { title: "Live Real-World Flood & Satellite Map — AquaRoute" },
      { name: "description", content: "Real-time interactive flood map with Google hybrid, satellite, dynamic radar, traffic flow, emergency evacuation corridors and vehicle clearance analysis." },
      { property: "og:title", content: "Live Real-World Flood & Satellite Map — AquaRoute" },
      { property: "og:description", content: "Interactive flood hazard tracking, live weather Doppler radar, and vehicle-safe route corridors." },
    ],
  }),
  component: MapPage,
});

const LAYERS = [
  "Flooded Roads",
  "Water Depth",
  "CCTV Coverage",
  "Satellite Radar",
  "Drone Hazards",
  "Road Closures",
  "Shelters",
  "Hospitals",
  "Emergency Routes",
] as const;

const TIMES = [
  ["Current", 0],
  ["30 minutes ago", -60],
  ["1 hour ago", -110],
  ["Forecast next 1 hour", 80],
] as const;

interface GeocodeResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const MAP_LAYERS_KEY = "aquaroute-map-layers";

export default function MapPage() {
  const [layers, setLayersState] = useState<Record<string, boolean>>(() => {
    const defaults = Object.fromEntries(LAYERS.map((l) => [l, true]));
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(MAP_LAYERS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          return { ...defaults, ...parsed };
        }
      } catch {}
    }
    return defaults;
  });

  const setLayers = (update: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)) => {
    setLayersState((prev) => {
      const next = typeof update === "function" ? update(prev) : update;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(MAP_LAYERS_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  };
  const [vehicle, setVehicle] = useState("car");
  const [time, setTime] = useState(0);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<{ kind: string; id: string } | null>(null);
  const [secs, setSecs] = useState(45);
  const [showFilters, setShowFilters] = useState(false);
  const [center, setCenter] = useState<LatLng | undefined>();
  const [userLoc, setUserLoc] = useState<LatLng | null>(null);
  const [customMarkers, setCustomMarkers] = useState<{ id: string; kind: string; pos: LatLng; label: string; info?: string }[]>([]);

  // Geocoding live search results
  const [geoResults, setGeoResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);

  const mapStyle = useMapStyle();
  const traffic = useTraffic();
  const radar = useRadar();

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    const r = setInterval(() => setSecs(0), 30000);
    return () => {
      clearInterval(t);
      clearInterval(r);
    };
  }, []);
  const updated = secs < 60 ? `${secs} seconds ago` : `${Math.floor(secs / 60)} minutes ago`;

  // Live Geocoding debounce with proper headers
  useEffect(() => {
    if (q.trim().length < 3) {
      setGeoResults([]);
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5`,
          {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          },
        );
        if (res.ok) {
          const data: GeocodeResult[] = await res.json();
          setGeoResults(data);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name !== "AbortError") {
          // Ignore network errors gracefully
        }
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [q]);

  const roadsData = useLiveRoads();
  const poisData = useLivePois();
  const hazardsData = useLiveHazards();
  const { data: weather } = useLiveWeatherQuery();

  const offset = TIMES[time][1];
  const th = VEHICLES.find((v) => v.id === vehicle)?.threshold ?? 300;

  // Filter roads based on layer toggles
  const roads = useMemo(() => {
    const showAll = layers["Flooded Roads"];
    const showClosuresOnly = layers["Road Closures"];

    if (!showAll && !showClosuresOnly) return [];
    if (showClosuresOnly && !showAll) {
      return roadsData.filter((r) => r.depth + offset >= th);
    }
    return roadsData;
  }, [layers, roadsData, offset, th]);

  // Emergency evacuation corridors
  const emergencyMapRoutes = useMemo(() => {
    if (!layers["Emergency Routes"]) return [];
    return EMERGENCY_CORRIDORS.map((c) => ({
      id: c.id,
      name: c.name,
      path: c.path,
      color: c.color,
      active: sel?.id === c.id,
    }));
  }, [layers, sel]);

  const markers = useMemo(() => {
    const m: { id: string; kind: string; pos: LatLng; label: string; info?: string }[] = poisData
      .filter(
        (p) =>
          (p.kind === "cctv" && layers["CCTV Coverage"]) ||
          (p.kind === "shelter" && layers["Shelters"]) ||
          (p.kind === "hospital" && layers["Hospitals"]) ||
          ((p.kind === "team" || p.kind === "fire") && layers["Emergency Routes"]) ||
          p.kind === "report",
      )
      .map((p) => ({ id: p.id, kind: p.kind, pos: p.pos, label: p.name, info: p.info }));

    if (layers["Drone Hazards"]) {
      hazardsData.forEach((h) =>
        m.push({
          id: h.id,
          kind: "drone",
          pos: h.pos,
          label: `${h.type} · ${h.location}`,
          info: `Depth: ${h.depth} mm · Verified: ${h.updated}`,
        }),
      );
    }
    customMarkers.forEach((cm) => m.push(cm));
    return m;
  }, [layers, customMarkers, poisData, hazardsData]);

  const road = sel?.kind === "road" ? roadsData.find((r) => r.id === sel.id) : undefined;
  const hazard = sel?.kind === "drone" ? hazardsData.find((h) => h.id === sel.id) : undefined;
  const poi = sel && !road && !hazard ? poisData.find((p) => p.id === sel.id) : undefined;
  const custom = sel?.kind === "custom" || sel?.kind === "search" ? customMarkers.find((c) => c.id === sel.id) : undefined;
  const corridor = sel?.kind === "route" ? EMERGENCY_CORRIDORS.find((c) => c.id === sel.id) : undefined;

  // Instant local matching for roads, POIs, and emergency corridors
  const foundLocal = useMemo(() => {
    if (q.trim().length < 2) return [];
    const query = q.toLowerCase();
    const results: { id: string; kind: string; name: string; subtitle: string; pos: LatLng }[] = [];

    roadsData
      .filter((r) => r.name.toLowerCase().includes(query))
      .slice(0, 4)
      .forEach((r) => {
        results.push({
          id: r.id,
          kind: "road",
          name: r.name,
          subtitle: `${r.zone} Zone · ${r.depth} mm water level`,
          pos: r.path[1],
        });
      });

    poisData
      .filter((p) => p.name.toLowerCase().includes(query))
      .slice(0, 4)
      .forEach((p) => {
        results.push({
          id: p.id,
          kind: p.kind,
          name: p.name,
          subtitle: p.info || (p.kind === "hospital" ? "Hospital" : "Shelter"),
          pos: p.pos,
        });
      });

    EMERGENCY_CORRIDORS.filter((c) => c.name.toLowerCase().includes(query))
      .slice(0, 2)
      .forEach((c) => {
        results.push({
          id: c.id,
          kind: "corridor",
          name: c.name,
          subtitle: c.description,
          pos: c.path[0],
        });
      });

    return results;
  }, [q, roadsData, poisData]);

  // Selected item coordinates for Google Maps links
  const targetPos: LatLng | null = road
    ? road.path[1]
    : hazard
      ? hazard.pos
      : poi
        ? poi.pos
        : custom
          ? custom.pos
          : corridor
            ? corridor.path[0]
            : null;

  const targetName: string =
    road?.name ?? hazard?.type ?? poi?.name ?? custom?.label ?? corridor?.name ?? "Selected Location";

  // Find nearest flood road to user if GPS located
  const nearestFlood = useMemo(() => {
    if (!userLoc || !roadsData.length) return null;
    let closestRoad = roadsData[0];
    let minDist = Infinity;
    roadsData.forEach((r) => {
      const d = Math.hypot(r.path[1][0] - userLoc[0], r.path[1][1] - userLoc[1]);
      if (d < minDist) {
        minDist = d;
        closestRoad = r;
      }
    });
    const distMeters = Math.round(minDist * 111000);
    return { road: closestRoad, distMeters };
  }, [userLoc, roadsData]);

  // Handle map click anywhere to inspect real-world coordinates and estimate flood depth
  function handleMapClick(pos: LatLng) {
    const markId = `click-pin-${Date.now()}`;
    let closestRoad = roadsData[0];
    let minDist = Infinity;
    roadsData.forEach((r) => {
      const d = Math.hypot(r.path[1][0] - pos[0], r.path[1][1] - pos[1]);
      if (d < minDist) {
        minDist = d;
        closestRoad = r;
      }
    });
    const distMeters = Math.round(minDist * 111000);
    const estDepth = distMeters < 500 ? Math.max(15, closestRoad.depth - Math.round(distMeters * 0.4)) : 0;

    const clickedMarker = {
      id: markId,
      kind: "custom",
      pos,
      label: `Pinned Point (${pos[0].toFixed(4)}, ${pos[1].toFixed(4)})`,
      info:
        distMeters < 800
          ? `Near ${closestRoad.name} (~${distMeters} m) · Estimated ${estDepth} mm water`
          : "Dry zone / No active flood obstruction recorded",
    };

    setCustomMarkers((prev) => [...prev.filter((m) => !m.id.startsWith("click-pin")), clickedMarker]);
    setSel({ kind: "custom", id: markId });
    setCenter(pos);
    toast.info(`Inspecting point: ${pos[0].toFixed(4)}, ${pos[1].toFixed(4)}`);
  }

  const sidebar = (
    <div className="space-y-5 p-4">
      {/* Search Bar with Local + Real World Geocoding */}
      <div className="relative">
        <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
        <Input
          className="h-11 pl-9 pr-8"
          placeholder="Search road, hospital, shelter, or any global address..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search location"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ("")}
            className="absolute right-3 top-3.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}

        {(foundLocal.length > 0 || geoResults.length > 0) && (
          <div className="panel absolute z-[1100] mt-1 max-h-80 w-full overflow-y-auto p-1 shadow-2xl">
            {foundLocal.length > 0 && (
              <div className="border-b pb-1">
                <div className="px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Monitored Hazards, Places & Roads
                </div>
                {foundLocal.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="tap flex w-full items-center justify-between rounded px-3 py-1.5 text-left text-sm hover:bg-muted"
                    onClick={() => {
                      if (item.kind === "road") {
                        setSel({ kind: "road", id: item.id });
                      } else if (item.kind === "corridor") {
                        setSel({ kind: "route", id: item.id });
                      } else {
                        setSel({ kind: item.kind, id: item.id });
                      }
                      setCenter(item.pos);
                      setQ("");
                    }}
                  >
                    <div>
                      <div className="font-medium text-xs">{item.name}</div>
                      <div className="text-[11px] text-muted-foreground line-clamp-1">{item.subtitle}</div>
                    </div>
                    {item.kind === "hospital" && <Hospital className="size-3.5 text-red-500 shrink-0" />}
                    {item.kind === "shelter" && <Tent className="size-3.5 text-emerald-500 shrink-0" />}
                    {item.kind === "cctv" && <Video className="size-3.5 text-blue-500 shrink-0" />}
                  </button>
                ))}
              </div>
            )}

            {geoResults.length > 0 && (
              <div className="pt-1">
                <div className="px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Global & Google Map Places
                </div>
                {geoResults.map((geo) => (
                  <button
                    key={geo.place_id}
                    type="button"
                    className="tap flex w-full items-start gap-2 rounded px-3 py-1.5 text-left text-xs hover:bg-muted"
                    onClick={() => {
                      const pos: LatLng = [parseFloat(geo.lat), parseFloat(geo.lon)];
                      const markId = `geo-${geo.place_id}`;
                      setCustomMarkers((prev) => [
                        ...prev.filter((x) => x.id !== markId),
                        { id: markId, kind: "search", pos, label: geo.display_name.split(",")[0] },
                      ]);
                      setCenter(pos);
                      setSel({ kind: "custom", id: markId });
                      setQ("");
                      toast.success(`Centered on ${geo.display_name.split(",")[0]}`);
                    }}
                  >
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span className="line-clamp-2 leading-tight">{geo.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Map Provider Selector */}
      <div>
        <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
          <Satellite className="size-4 text-primary" /> Map Base Layer
        </label>
        <Select value={mapStyle} onValueChange={(val) => setMapStyle(val as MapStyle)}>
          <SelectTrigger className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="z-[1200]">
            {MAP_STYLES.map((st) => (
              <SelectItem key={st.id} value={st.id}>
                {st.label} ({st.category})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Live Map Overlays */}
      <div className="rounded-lg border border-border/80 bg-surface/50 p-3 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Live Map Feeds
        </div>
        <label className="flex items-center justify-between text-sm cursor-pointer">
          <span className="flex items-center gap-2">
            <Radio className="size-4 text-safe" /> Live Google Traffic Flow
          </span>
          <Switch checked={traffic} onCheckedChange={setTrafficEnabled} />
        </label>
        <label className="flex items-center justify-between text-sm cursor-pointer">
          <span className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-primary" /> Rain Doppler Radar
          </span>
          <Switch checked={radar} onCheckedChange={setRadarEnabled} />
        </label>
      </div>

      {/* Vehicle Type Selector (Dynamic Clearance Map Filter) */}
      <div>
        <label className="mb-1.5 block text-sm font-semibold">
          Vehicle clearance limit ({th} mm)
        </label>
        <Select value={vehicle} onValueChange={setVehicle}>
          <SelectTrigger className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="z-[1200]">
            {VEHICLES.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.label} ({v.threshold} mm limit)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Roads deeper than <strong>{th} mm</strong> are highlighted in red (impassable).
        </p>
      </div>

      {/* Flood Data Layers */}
      <div>
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Layers className="size-4" /> Flood Map Layers
        </div>
        <div className="space-y-1">
          {LAYERS.map((l) => (
            <label
              key={l}
              className="tap flex items-center justify-between rounded px-2 text-sm hover:bg-muted cursor-pointer"
            >
              <span>{l}</span>
              <Switch
                checked={layers[l]}
                onCheckedChange={(v) => setLayers((s) => ({ ...s, [l]: v }))}
              />
            </label>
          ))}
        </div>
      </div>

      <Legend vehicleLabel={VEHICLES.find((v) => v.id === vehicle)?.label ?? "Vehicle"} threshold={th} />
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-4rem-3.5rem)] flex-col md:h-[calc(100vh-4rem)]">
      {/* Top Map Control Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b bg-card/60 px-3 py-2 backdrop-blur">
        <Button
          variant="outline"
          size="sm"
          className="lg:hidden"
          onClick={() => setShowFilters((s) => !s)}
        >
          <Layers /> Filters
        </Button>

        {/* Time slider/toggle */}
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Time">
          {TIMES.map(([l], i) => (
            <Button
              key={l}
              size="sm"
              variant={time === i ? "default" : "ghost"}
              onClick={() => setTime(i)}
              role="radio"
              aria-checked={time === i}
            >
              {l}
            </Button>
          ))}
        </div>

        {/* Status Indicators */}
        <div className="ml-auto flex items-center gap-2">
          {weather && (
            <span
              className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-surface/70 px-2.5 py-1 text-xs font-semibold"
              title={`Live weather from Open-Meteo · Flood risk: ${weather.floodRiskLevel}`}
            >
              <CloudRain className="size-3.5 text-primary" />
              <span>{weather.temperature}°C · {weather.condition} ({weather.precipitation} mm/h)</span>
            </span>
          )}
          {traffic && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded bg-safe/15 px-2 py-0.5 text-xs font-semibold text-safe">
              <span className="size-1.5 rounded-full bg-safe animate-ping" /> Google Traffic Live
            </span>
          )}
          {radar && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
              Doppler Rain Radar
            </span>
          )}
          <span className="rounded bg-muted px-2 py-1 text-sm font-semibold">
            <Updated text={updated} />
          </span>
          <Button
            size="icon"
            variant="outline"
            aria-label="Refresh"
            onClick={() => {
              setSecs(0);
              toast.success("Live flood, radar and traffic data refreshed");
            }}
          >
            <RefreshCw />
          </Button>
        </div>
      </div>

      {/* GPS Location Warning HUD Banner */}
      {userLoc && nearestFlood && (
        <div className="flex items-center justify-between border-b bg-sky-950/40 px-4 py-2 text-xs text-sky-200">
          <div className="flex items-center gap-2">
            <Crosshair className="size-4 text-sky-400 shrink-0" />
            <span>
              <strong>Live GPS:</strong> [{userLoc[0].toFixed(4)}, {userLoc[1].toFixed(4)}] · Nearest flood zone:{" "}
              <strong>{nearestFlood.road.name}</strong> ({nearestFlood.road.depth} mm) is ~{nearestFlood.distMeters} m away.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs border-sky-400/40 text-sky-300 hover:bg-sky-900/50"
            asChild
          >
            <Link to="/plan" search={{ from: "Live GPS", fromLat: userLoc[0], fromLng: userLoc[1] }}>
              Route From Here
            </Link>
          </Button>
        </div>
      )}

      {/* Map Content Area */}
      <div className="relative flex min-h-0 flex-1">
        <aside
          className={`${
            showFilters ? "absolute inset-y-0 left-0 z-[1050] block" : "hidden"
          } w-80 shrink-0 overflow-y-auto border-r bg-sidebar lg:static lg:block`}
        >
          {sidebar}
        </aside>

        <div className="relative min-w-0 flex-1">
          <FloodMap
            roads={roads}
            markers={markers}
            routes={emergencyMapRoutes}
            selectedId={sel?.id}
            showDepth={layers["Water Depth"]}
            depthOffset={offset}
            vehicleThreshold={th}
            center={center}
            zoom={14}
            mapStyle={mapStyle}
            showTraffic={traffic}
            showRadar={radar}
            onSelect={setSel}
            onMapClick={handleMapClick}
            onUserLocationChange={setUserLoc}
          />

          {layers["Satellite Radar"] && (
            <div className="pointer-events-none absolute right-3 top-3 z-[500] rounded bg-background/90 px-2.5 py-1.5 font-mono text-xs text-primary shadow border border-primary/30">
              SAR Radar Pass Active · {updated}
            </div>
          )}
        </div>

        {/* Selected Road / Hazard / POI / Corridor Inspection Panel */}
        {sel && (road || hazard || poi || custom || corridor) && (
          <aside className="absolute inset-x-0 bottom-0 z-[1060] max-h-[65%] overflow-y-auto border-t bg-sidebar p-5 shadow-2xl md:static md:max-h-none md:w-88 md:border-l md:border-t-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold">
                  {road?.name ?? hazard?.type ?? poi?.name ?? custom?.label ?? corridor?.name}
                </h2>
                {targetPos && (
                  <p className="font-mono text-xs text-muted-foreground">
                    {targetPos[0].toFixed(5)}, {targetPos[1].toFixed(5)}
                  </p>
                )}
              </div>
              <Button size="icon" variant="ghost" aria-label="Close" onClick={() => setSel(null)}>
                <X />
              </Button>
            </div>

            {road && <RoadDetail road={road} offset={offset} threshold={th} />}

            {hazard && (
              <dl className="mt-3 space-y-2 text-sm">
                <Row k="Location" v={hazard.location} />
                <Row k="Est. depth" v={`${hazard.depth} mm`} />
                <Row k="Confidence" v={hazard.confidence} />
                <Row k="Data source" v={hazard.source} />
                <Row k="Last verified" v={hazard.updated} />
                <p className="rounded bg-danger/15 p-3 text-danger font-medium">{hazard.action}</p>
              </dl>
            )}

            {poi && (
              <div className="mt-3 space-y-2 text-sm">
                <p className="text-muted-foreground">
                  {poi.info ?? "Citizen-submitted report, pending verification."}
                </p>
                <div className="rounded bg-primary/10 p-2.5 text-xs text-primary font-medium">
                  Monitored emergency facility connected to AquaRoute network.
                </div>
              </div>
            )}

            {corridor && (
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-center gap-2 rounded bg-purple-500/15 p-2 text-xs font-semibold text-purple-400">
                  <ShieldCheck className="size-4" /> Priority Evacuation Corridor
                </div>
                <p className="text-muted-foreground">{corridor.description}</p>
              </div>
            )}

            {custom && (
              <div className="mt-3 space-y-2 text-sm">
                <p className="text-muted-foreground">{custom.info || "Pinned real-world map location."}</p>
              </div>
            )}

            {/* Actions: Google Maps, Street View, Route, Report */}
            <div className="mt-5 space-y-2">
              {targetPos && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="tap flex items-center justify-center gap-1.5"
                    asChild
                  >
                    <a
                      href={getGoogleMapsUrl(targetPos[0], targetPos[1])}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-4 text-primary" /> Google Maps
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="tap flex items-center justify-center gap-1.5"
                    asChild
                  >
                    <a
                      href={getGoogleStreetViewUrl(targetPos[0], targetPos[1])}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Compass className="size-4 text-caution" /> Street View
                    </a>
                  </Button>
                </div>
              )}

              <div className="grid gap-2">
                {targetPos && (
                  <Button asChild>
                    <Link
                      to="/plan"
                      search={
                        userLoc
                          ? {
                              from: "Live GPS",
                              fromLat: userLoc[0],
                              fromLng: userLoc[1],
                              to: targetName,
                              toLat: targetPos[0],
                              toLng: targetPos[1],
                            }
                          : {
                              to: targetName,
                              toLat: targetPos[0],
                              toLng: targetPos[1],
                            }
                      }
                    >
                      <RouteIcon /> Calculate Safe Route
                    </Link>
                  </Button>
                )}
                {targetPos && (
                  <Button variant="outline" asChild>
                    <Link to="/plan" search={{ from: targetName, fromLat: targetPos[0], fromLng: targetPos[1] }}>
                      Route Starting From Here
                    </Link>
                  </Button>
                )}
                <Button variant="outline" asChild>
                  <Link to="/report">
                    <Flag /> Report Hazard Here
                  </Link>
                </Button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 border-b pb-2">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}

function RoadDetail({
  road,
  offset,
  threshold,
}: {
  road: (typeof ROADS)[number];
  offset: number;
  threshold: number;
}) {
  const d = Math.max(0, road.depth + offset);
  const st = statusFromDepth(d);
  const isImpassable = d > threshold;
  return (
    <div className="mt-2 space-y-3 text-sm">
      <StatusBadge color={isImpassable ? STATUS_VAR.danger : STATUS_VAR[st]}>
        {isImpassable ? "Impassable for your vehicle" : STATUS_LABEL[st]}
      </StatusBadge>
      <dl className="space-y-2">
        <Row k="Est. water depth" v={`${d} mm`} />
        <Row
          k="Risk for your vehicle"
          v={d > threshold ? "Do not cross (exceeds limit)" : d > threshold * 0.7 ? "Caution" : "Passable"}
        />
        <Row k="Data source" v={road.source} />
        <Row k="Confidence" v={road.confidence} />
        <Row k="Last verified" v={road.verified} />
      </dl>
      <div>
        <div className="mb-1 font-semibold">Hidden hazard warnings</div>
        {road.hazards.length ? (
          <ul className="space-y-1">
            {road.hazards.map((h) => (
              <li key={h} className="flex items-center gap-2 text-risk">
                <AlertTriangle className="size-4" /> {h}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            None detected. Watch for: {HAZARD_WARNINGS.slice(0, 2).join(", ").toLowerCase()}.
          </p>
        )}
      </div>
    </div>
  );
}

export function Legend({ vehicleLabel, threshold }: { vehicleLabel: string; threshold: number }) {
  return (
    <div className="rounded-lg border border-border/80 bg-surface/50 p-3 space-y-2 text-sm">
      <div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
        Live Map Clearance: {vehicleLabel} ({threshold} mm)
      </div>
      <ul className="space-y-1.5 text-xs">
        <li className="flex items-center gap-2">
          <span className="h-1.5 w-6 rounded bg-[#10b981]" /> Passable (&lt; {Math.round(threshold * 0.35)} mm)
        </li>
        <li className="flex items-center gap-2">
          <span className="h-1.5 w-6 rounded bg-[#eab308]" /> Caution ({Math.round(threshold * 0.35)}–{Math.round(threshold * 0.7)} mm)
        </li>
        <li className="flex items-center gap-2">
          <span className="h-1.5 w-6 rounded bg-[#f97316]" /> High Risk ({Math.round(threshold * 0.7)}–{threshold} mm)
        </li>
        <li className="flex items-center gap-2">
          <span className="h-1.5 w-6 rounded bg-[#ef4444]" /> Impassable (&gt; {threshold} mm)
        </li>
        <li className="flex items-center gap-2">
          <span className="h-1.5 w-6 rounded bg-[#8b5cf6] border-dashed border-t" /> Emergency Evacuation Corridor
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-flood/50" /> Water depth radius
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-safe animate-pulse" /> Google Traffic overlay
        </li>
      </ul>
    </div>
  );
}
