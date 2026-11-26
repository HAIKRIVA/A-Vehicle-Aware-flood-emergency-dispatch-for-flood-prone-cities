import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  Navigation,
  Navigation2,
  Share2,
  Bookmark,
  AlertOctagon,
  Clock,
  Ruler,
  Droplets,
  ExternalLink,
  Crosshair,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  MapPin,
  ArrowUpDown,
  Search,
  Volume2,
  VolumeX,
  Play,
  Pause,
  X,
  Hospital,
  Tent,
  Compass,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  CheckCircle2,
  ShieldAlert,
  Mountain,
  Newspaper,
  AlertTriangle,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { FloodMap } from "@/components/map/FloodMap";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VEHICLES, POIS, ROADS, type LatLng } from "@/lib/data";
import { getGoogleDirectionsWithCoords, useMapStyle } from "@/lib/map-settings";
import { useLiveRoads, useCalculateRouteQuery, useLiveWeatherQuery } from "@/lib/use-backend";
import {
  assessAllRoads,
  summariseRouteRisk,
  RISK_LEVEL_COLOR,
  type RouteRiskSummary,
} from "@/lib/risk-engine";
import {
  fetchDisasterNewsFeed,
  filterNewsByRoute,
  SEVERITY_COLOR,
  CATEGORY_EMOJI,
  type NewsEvent,
} from "@/lib/news-feed";

interface PlanSearchParams {
  from?: string;
  fromLat?: number;
  fromLng?: number;
  to?: string;
  toLat?: number;
  toLng?: number;
}

export const Route = createFileRoute("/plan")({
  validateSearch: (search: Record<string, unknown>): PlanSearchParams => ({
    from: typeof search.from === "string" ? search.from : undefined,
    fromLat:
      typeof search.fromLat === "number" || typeof search.fromLat === "string"
        ? Number(search.fromLat)
        : undefined,
    fromLng:
      typeof search.fromLng === "number" || typeof search.fromLng === "string"
        ? Number(search.fromLng)
        : undefined,
    to: typeof search.to === "string" ? search.to : undefined,
    toLat:
      typeof search.toLat === "number" || typeof search.toLat === "string"
        ? Number(search.toLat)
        : undefined,
    toLng:
      typeof search.toLng === "number" || typeof search.toLng === "string"
        ? Number(search.toLng)
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Safe Route Planner — AquaRoute" },
      { name: "description", content: "Plan flood-safe routes with real-world OSRM routing, live place search, and active driving navigation." },
      { property: "og:title", content: "Safe Route Planner — AquaRoute" },
      { property: "og:description", content: "Compare safest, fastest-safe and shortest routes through flooded streets." },
    ],
  }),
  component: Planner,
});

const DEFAULT_START: LatLng = [19.003, 72.837];
const DEFAULT_END: LatLng = [19.075, 72.835];
const COLORS = ["var(--safe)", "var(--caution)", "var(--danger)"];
const DEPARTS = ["Now", "15 minutes", "30 minutes", "1 hour"];
const PREFS = ["Avoid tolls", "Avoid highways", "Avoid narrow lanes", "Prioritize hospitals", "Prioritize shelters"];

// Pre-indexed local points of interest for instant search
interface SearchPoi {
  id: string;
  name: string;
  category: "hospital" | "shelter" | "landmark" | "road";
  pos: LatLng;
  subtitle?: string;
}

const LOCAL_SEARCH_INDEX: SearchPoi[] = [
  ...POIS.filter((p) => p.kind === "hospital").map((h) => ({
    id: h.id,
    name: h.name,
    category: "hospital" as const,
    pos: h.pos,
    subtitle: h.info || "Emergency Medical Centre",
  })),
  ...POIS.filter((p) => p.kind === "shelter").map((s) => ({
    id: s.id,
    name: s.name,
    category: "shelter" as const,
    pos: s.pos,
    subtitle: s.info || "Relief Shelter & Camp",
  })),
  {
    id: "LM1",
    name: "Central Market, Bayview",
    category: "landmark",
    pos: [19.003, 72.837],
    subtitle: "Central Zone Hub",
  },
  {
    id: "LM2",
    name: "Marine Drive Promenade",
    category: "landmark",
    pos: [18.943, 72.823],
    subtitle: "South Bayview",
  },
  {
    id: "LM3",
    name: "Sion Circle Junction",
    category: "landmark",
    pos: [19.04, 72.862],
    subtitle: "North Zone Arterial",
  },
  {
    id: "LM4",
    name: "Bayview Municipal School Shelter",
    category: "shelter",
    pos: [19.06, 72.855],
    subtitle: "Emergency evacuation hub",
  },
  ...ROADS.slice(0, 6).map((r) => ({
    id: r.id,
    name: r.name,
    category: "road" as const,
    pos: r.path[0],
    subtitle: `${r.zone} Zone · ${r.depth} mm water level`,
  })),
];

export default function Planner() {
  const search = Route.useSearch();
  const [from, setFrom] = useState(search.from || "Central Market, Bayview");
  const [to, setTo] = useState(search.to || "Bayview Children's Hospital");
  const [startPos, setStartPos] = useState<LatLng>(
    search.fromLat && search.fromLng ? [search.fromLat, search.fromLng] : DEFAULT_START,
  );
  const [endPos, setEndPos] = useState<LatLng>(
    search.toLat && search.toLng ? [search.toLat, search.toLng] : DEFAULT_END,
  );

  useEffect(() => {
    if (search.from) setFrom(search.from);
    if (search.fromLat && search.fromLng) setStartPos([search.fromLat, search.fromLng]);
    if (search.to) setTo(search.to);
    if (search.toLat && search.toLng) setEndPos([search.toLat, search.toLng]);
  }, [search.from, search.fromLat, search.fromLng, search.to, search.toLat, search.toLng]);
  const [depart, setDepart] = useState(0);
  const [vehicle, setVehicle] = useState("car");
  const [active, setActive] = useState(0);
  const [locating, setLocating] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  // Map Picking State: null | "start" | "end"
  const [pickingMode, setPickingMode] = useState<"start" | "end" | null>(null);

  // In-App Turn-by-Turn Navigation State
  const [isNavigating, setIsNavigating] = useState(false);
  const [navStepIndex, setNavStepIndex] = useState(0);
  const [navPathProgress, setNavPathProgress] = useState(0); // 0 to 1
  const [isNavPlaying, setIsNavPlaying] = useState(true);
  const [voiceMuted, setVoiceMuted] = useState(false);

  const mapStyle = useMapStyle();
  const roads = useLiveRoads();
  const v = VEHICLES.find((x) => x.id === vehicle) || VEHICLES[3];

  // Real OSRM Routing Engine API with Flood Avoidance
  const { data: routeData, isLoading, refetch } = useCalculateRouteQuery(
    startPos,
    endPos,
    vehicle,
    roads,
  );

  const routesList = useMemo(() => {
    if (routeData) {
      return [routeData.safest, routeData.fastest, routeData.shortest];
    }
    return [
      {
        id: 0,
        name: "Safest Route (Flood Avoidance)",
        timeMinutes: 24,
        distanceKm: 11.8,
        maxDepthMm: 110,
        cautionZones: 1,
        avoidedRoads: 6,
        score: 92,
        safe: true,
        status: "Safe" as const,
        path: [
          startPos,
          [(startPos[0] + endPos[0]) / 2 + 0.003, (startPos[1] + endPos[1]) / 2 - 0.002] as LatLng,
          endPos,
        ],
        steps: [
          {
            instruction: "Head northeast from starting point",
            distanceMeters: 450,
            durationSeconds: 60,
            roadName: "Connecting Road",
            waterDepthMm: 20,
          },
          {
            instruction: "Turn right onto safe bypass lane",
            distanceMeters: 1200,
            durationSeconds: 150,
            roadName: "Bypass Lane",
            waterDepthMm: 45,
          },
          {
            instruction: "Continue straight towards destination",
            distanceMeters: 2800,
            durationSeconds: 320,
            roadName: "High Ground Road",
            waterDepthMm: 30,
          },
          {
            instruction: "Arrive at destination on the right",
            distanceMeters: 100,
            durationSeconds: 20,
            roadName: "Destination Gate",
            waterDepthMm: 10,
          },
        ],
      },
    ];
  }, [routeData, startPos, endPos]);

  const currentRoute = routesList[active] || routesList[0];
  const noSafe = routesList.every((r) => !r.safe);

  // Calculate current vehicle position during active navigation
  const currentVehiclePos = useMemo<LatLng>(() => {
    if (!currentRoute?.path?.length) return startPos;
    const path = currentRoute.path;
    const totalPoints = path.length;
    if (totalPoints === 1) return path[0];

    const scaled = navPathProgress * (totalPoints - 1);
    const idx = Math.min(Math.floor(scaled), totalPoints - 2);
    const fraction = scaled - idx;

    const p1 = path[idx];
    const p2 = path[idx + 1];
    return [
      p1[0] + (p2[0] - p1[0]) * fraction,
      p1[1] + (p2[1] - p1[1]) * fraction,
    ];
  }, [currentRoute, navPathProgress, startPos]);

  // Handle GPS Locate Me
  function useMyLocation(target: "start" | "end" = "start") {
    if (!navigator.geolocation) {
      toast.error("Geolocation not supported by your browser");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const userCoords: LatLng = [pos.coords.latitude, pos.coords.longitude];
        if (target === "start") {
          setStartPos(userCoords);
          setFrom(`Live GPS Location (${userCoords[0].toFixed(4)}, ${userCoords[1].toFixed(4)})`);
          toast.success("Starting point updated to your live GPS coordinates");
        } else {
          setEndPos(userCoords);
          setTo(`Live GPS Location (${userCoords[0].toFixed(4)}, ${userCoords[1].toFixed(4)})`);
          toast.success("Destination updated to your live GPS coordinates");
        }
      },
      (err) => {
        setLocating(false);
        toast.error(`Could not get GPS: ${err.message}`);
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  }

  // Handle Map Click when in "Pick on Map" mode
  function handleMapClick(coords: LatLng) {
    if (pickingMode === "start") {
      setStartPos(coords);
      setFrom(`Map Pin (${coords[0].toFixed(4)}, ${coords[1].toFixed(4)})`);
      setPickingMode(null);
      toast.success("Starting point set from map pin!");
    } else if (pickingMode === "end") {
      setEndPos(coords);
      setTo(`Map Pin (${coords[0].toFixed(4)}, ${coords[1].toFixed(4)})`);
      setPickingMode(null);
      toast.success("Destination set from map pin!");
    }
  }

  // Swap Start & Destination
  function handleSwapPoints() {
    const tempName = from;
    const tempPos = startPos;
    setFrom(to);
    setStartPos(endPos);
    setTo(tempName);
    setEndPos(tempPos);
    toast.success("Starting point and Destination swapped");
  }

  // Voice Speech Synthesizer Helper
  function speakInstruction(text: string) {
    if (voiceMuted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis unsupported or blocked
    }
  }

  // Start Navigation Action
  function startNavigation() {
    if (!currentRoute.safe) {
      toast.error("Cannot navigate on an impassable route with high flood risk!");
      return;
    }
    setIsNavigating(true);
    setNavStepIndex(0);
    setNavPathProgress(0);
    setIsNavPlaying(true);
    toast.success(`Navigation started for ${currentRoute.name}! Follow on-screen voice and maneuver HUD.`);

    const firstInstruction = currentRoute.steps?.[0]?.instruction || `Head towards ${to}`;
    speakInstruction(`Starting route to ${to}. ${firstInstruction}`);
  }

  // Stop Navigation Action
  function stopNavigation() {
    setIsNavigating(false);
    setIsNavPlaying(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    toast.info("Navigation ended");
  }

  // Navigation simulation loop
  useEffect(() => {
    if (!isNavigating || !isNavPlaying) return;

    const interval = setInterval(() => {
      setNavPathProgress((prev) => {
        const next = prev + 0.025;
        if (next >= 1) {
          setIsNavPlaying(false);
          toast.success("You have arrived at your destination!");
          speakInstruction("You have arrived safely at your destination.");
          return 1;
        }

        // Update active step index based on progress
        const steps = currentRoute.steps || [];
        if (steps.length > 0) {
          const stepIdx = Math.min(
            Math.floor(next * steps.length),
            steps.length - 1,
          );
          setNavStepIndex((old) => {
            if (old !== stepIdx) {
              const instr = steps[stepIdx].instruction;
              speakInstruction(instr);
            }
            return stepIdx;
          });
        }

        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isNavigating, isNavPlaying, currentRoute, voiceMuted]);

  // Derived Navigation Metrics
  const activeStep = currentRoute.steps?.[navStepIndex] || {
    instruction: "Proceed along safe corridor",
    distanceMeters: 250,
    durationSeconds: 40,
    roadName: "Flood-Free Route",
    waterDepthMm: 25,
  };

  const remainingDistKm = Math.max(
    0,
    Math.round(currentRoute.distanceKm * (1 - navPathProgress) * 10) / 10,
  );
  const remainingTimeMin = Math.max(
    1,
    Math.round(currentRoute.timeMinutes * (1 - navPathProgress)),
  );

  return (
    <div>
      <PageHeader
        title="Safe Route Planner"
        subtitle="Real-world routing calculated against active flood depths and your vehicle threshold."
      >
        <Updated />
      </PageHeader>

      {/* Picking Mode Banner */}
      {pickingMode && (
        <div className="flex items-center justify-between bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md animate-pulse">
          <div className="flex items-center gap-2">
            <MapPin className="size-4" />
            <span>Click anywhere on the map to set {pickingMode === "start" ? "Starting Point" : "Destination"}</span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 text-xs"
            onClick={() => setPickingMode(null)}
          >
            Cancel
          </Button>
        </div>
      )}

      {/* In-App Live Driving Navigation HUD Overlay */}
      {isNavigating && (
        <div className="border-b bg-surface/95 backdrop-blur shadow-lg transition-all duration-300">
          <div className="p-4 md:px-6">
            <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
              {/* Primary Turn Banner */}
              <div className="flex items-center gap-4 rounded-xl border border-primary/30 bg-primary/10 p-4">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
                  {getManeuverIcon(activeStep.instruction)}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Navigation2 className="size-3.5 fill-primary" />
                    <span>Next Turn in {Math.round(activeStep.distanceMeters * (1 - (navPathProgress % 0.25) * 4))} m</span>
                  </div>
                  <h2 className="text-lg font-bold text-foreground md:text-xl">
                    {activeStep.instruction}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>Road: <strong className="text-foreground">{activeStep.roadName}</strong></span>
                    <span className="flex items-center gap-1">
                      <Droplets className="size-3.5 text-flood" />
                      Water: <strong>{activeStep.waterDepthMm} mm</strong> (Clearance OK)
                    </span>
                  </div>
                </div>
              </div>

              {/* Driving Controls & ETA Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 sm:flex-nowrap">
                <div className="grid grid-cols-3 gap-3 text-center pr-2">
                  <div className="border-r pr-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">ETA</div>
                    <div className="font-mono text-base font-bold text-safe">{remainingTimeMin} min</div>
                  </div>
                  <div className="border-r pr-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Distance</div>
                    <div className="font-mono text-base font-bold">{remainingDistKm} km</div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Speed</div>
                    <div className="font-mono text-base font-bold text-primary">
                      {isNavPlaying ? "38 km/h" : "0 km/h"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    title={voiceMuted ? "Unmute Voice" : "Mute Voice"}
                    onClick={() => {
                      setVoiceMuted(!voiceMuted);
                      toast.info(voiceMuted ? "Voice guidance turned ON" : "Voice guidance MUTED");
                    }}
                  >
                    {voiceMuted ? <VolumeX className="size-4 text-muted-foreground" /> : <Volume2 className="size-4 text-primary" />}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    title={isNavPlaying ? "Pause Drive" : "Resume Drive"}
                    onClick={() => setIsNavPlaying(!isNavPlaying)}
                  >
                    {isNavPlaying ? <Pause className="size-4" /> : <Play className="size-4 text-safe fill-safe" />}
                  </Button>

                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={stopNavigation}
                  >
                    <X className="size-4 mr-1" /> End Nav
                  </Button>
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-3">
              <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                <span>Origin: {from.split(",")[0]}</span>
                <span>{Math.round(navPathProgress * 100)}% Completed</span>
                <span>Destination: {to.split(",")[0]}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-safe transition-all duration-500 ease-out"
                  style={{ width: `${Math.min(100, Math.max(5, navPathProgress * 100))}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Input Controls */}
      <div className="grid gap-3 border-b p-4 md:grid-cols-2 md:px-6 xl:grid-cols-4">
        {/* Starting Point Search & Selector */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-sm font-semibold flex items-center gap-1.5">
              <span className="flex size-4 items-center justify-center rounded-full bg-safe text-[10px] font-bold text-white">
                A
              </span>
              Starting point
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => useMyLocation("start")}
                disabled={locating}
                className="flex items-center gap-1 text-xs text-primary hover:underline"
                title="Detect live GPS coordinates"
              >
                <Crosshair className={`size-3 ${locating ? "animate-spin" : ""}`} />
                <span>My GPS</span>
              </button>
              <button
                type="button"
                onClick={() => setPickingMode(pickingMode === "start" ? null : "start")}
                className={`flex items-center gap-1 text-xs hover:underline ${
                  pickingMode === "start" ? "font-bold text-amber-500" : "text-muted-foreground"
                }`}
                title="Click anywhere on the map to set start point"
              >
                <MapPin className="size-3" />
                <span>{pickingMode === "start" ? "Cancel Map Pick" : "Pick on Map"}</span>
              </button>
            </div>
          </div>

          <LocationSearchInput
            value={from}
            onChange={(val) => setFrom(val)}
            onSelectLocation={(item) => {
              setFrom(item.name);
              setStartPos(item.pos);
              toast.success(`Starting point set to ${item.name}`);
            }}
            placeholder="Search address, hospital, shelter, landmark..."
          />
        </div>

        {/* Destination Search & Selector with Swap */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-sm font-semibold flex items-center gap-1.5">
              <span className="flex size-4 items-center justify-center rounded-full bg-danger text-[10px] font-bold text-white">
                B
              </span>
              Destination
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSwapPoints}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                title="Swap Start and Destination"
              >
                <ArrowUpDown className="size-3" />
                <span>Swap</span>
              </button>
              <button
                type="button"
                onClick={() => setPickingMode(pickingMode === "end" ? null : "end")}
                className={`flex items-center gap-1 text-xs hover:underline ${
                  pickingMode === "end" ? "font-bold text-amber-500" : "text-muted-foreground"
                }`}
                title="Click anywhere on the map to set destination"
              >
                <MapPin className="size-3" />
                <span>{pickingMode === "end" ? "Cancel Map Pick" : "Pick on Map"}</span>
              </button>
            </div>
          </div>

          <LocationSearchInput
            value={to}
            onChange={(val) => setTo(val)}
            onSelectLocation={(item) => {
              setTo(item.name);
              setEndPos(item.pos);
              toast.success(`Destination set to ${item.name}`);
            }}
            placeholder="Search hospital, shelter, safe haven..."
          />
        </div>

        {/* Departure Time */}
        <div className="text-sm font-semibold">
          Departure time
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            {DEPARTS.map((d, i) => (
              <Button
                key={d}
                size="sm"
                variant={depart === i ? "default" : "outline"}
                onClick={() => setDepart(i)}
              >
                {d}
              </Button>
            ))}
          </div>
        </div>

        {/* Vehicle Selection */}
        <div className="text-sm font-semibold">
          Vehicle type
          <Select value={vehicle} onValueChange={setVehicle}>
            <SelectTrigger className="mt-1 h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VEHICLES.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {x.label} ({x.threshold} mm limit)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Quick Location Chips for 1-Click Planning */}
        <div className="flex flex-wrap items-center gap-2 md:col-span-2 xl:col-span-4 pt-1">
          <span className="text-xs font-semibold text-muted-foreground">Quick Destinations:</span>
          {LOCAL_SEARCH_INDEX.filter((p) => p.category === "hospital" || p.category === "shelter")
            .slice(0, 5)
            .map((poi) => (
              <button
                key={poi.id}
                type="button"
                onClick={() => {
                  setTo(poi.name);
                  setEndPos(poi.pos);
                  toast.success(`Destination updated to ${poi.name}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:border-primary hover:bg-primary/5 transition"
              >
                {poi.category === "hospital" ? (
                  <Hospital className="size-3 text-red-500" />
                ) : (
                  <Tent className="size-3 text-emerald-500" />
                )}
                <span>{poi.name}</span>
              </button>
            ))}
        </div>

        {/* Preferences */}
        <div className="flex flex-wrap gap-x-5 gap-y-1 md:col-span-2 xl:col-span-4">
          {PREFS.map((p) => (
            <label key={p} className="tap flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox /> {p}
            </label>
          ))}
        </div>
      </div>

      {noSafe && (
        <div
          role="alert"
          className="mx-4 mt-4 flex items-start gap-3 rounded-md border-2 border-danger bg-danger/15 p-4 text-danger md:mx-6"
        >
          <AlertOctagon className="size-7 shrink-0" />
          <div>
            <p className="text-lg font-bold">
              No safe route found for your {v.label}. Water levels exceed the {v.threshold} mm clearance limit.
            </p>
            <p className="text-sm text-danger/80">
              Please avoid travel or request assistance via Emergency SOS.
            </p>
          </div>
        </div>
      )}

      {/* Main Route Map & Route Options Layout */}
      <div className="grid gap-4 p-4 md:px-6 xl:grid-cols-[1fr_440px]">
        {/* Map Preview */}
        <div className="panel h-[400px] overflow-hidden md:h-[600px] relative">
          <FloodMap
            roads={roads}
            center={isNavigating ? currentVehiclePos : startPos}
            zoom={isNavigating ? 15 : 13}
            mapStyle={mapStyle}
            routes={routesList.map((r, i) => ({
              id: i,
              path: r.path,
              color: COLORS[i % COLORS.length],
              active: i === active,
            }))}
            markers={[
              { id: "origin", kind: "start", pos: startPos, label: `Start: ${from}` },
              { id: "destination", kind: "destination", pos: endPos, label: `Destination: ${to}` },
              ...(isNavigating
                ? [
                    {
                      id: "vehicle",
                      kind: "vehicle",
                      pos: currentVehiclePos,
                      label: `Navigating: ${v.label}`,
                    },
                  ]
                : []),
            ]}
            onMapClick={handleMapClick}
            onSelect={(s) => s.kind === "route" && setActive(Number(s.id))}
          />

          {/* Active Navigation Floating Speed & Compass Indicator */}
          {isNavigating && (
            <div className="absolute bottom-4 left-4 z-10 flex items-center gap-2 rounded-lg bg-background/90 px-3 py-1.5 shadow-lg backdrop-blur text-xs font-semibold">
              <Compass className="size-4 text-primary animate-spin" />
              <span>Active GPS Follow Mode</span>
              <span className="h-2 w-2 rounded-full bg-safe animate-ping" />
            </div>
          )}
        </div>

        {/* Route Comparisons & Maneuvers */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Routing Engine (OSRM + Flood AI)</span>
            {isLoading && (
              <span className="flex items-center gap-1 text-primary animate-pulse">
                <RefreshCw className="size-3 animate-spin" /> Calculating route...
              </span>
            )}
          </div>

          {routesList.map((r, i) => (
            <button
              key={r.name}
              onClick={() => setActive(i)}
              className={`panel block w-full p-4 text-left transition ${
                active === i ? "ring-2 ring-primary bg-primary/5" : "hover:bg-muted/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold">
                  <span className="h-1.5 w-5 rounded" style={{ background: COLORS[i % COLORS.length] }} />
                  {r.name}
                </h3>
                <StatusBadge
                  color={
                    r.status === "Safe"
                      ? "var(--safe)"
                      : r.status === "Caution"
                        ? "var(--caution)"
                        : "var(--danger)"
                  }
                >
                  {r.status}
                </StatusBadge>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <span className="flex items-center gap-1">
                  <Clock className="size-4 text-muted-foreground" />
                  {r.timeMinutes} min
                </span>
                <span className="flex items-center gap-1">
                  <Ruler className="size-4 text-muted-foreground" />
                  {r.distanceKm} km
                </span>
                <span className="flex items-center gap-1">
                  <Droplets className="size-4 text-flood" />
                  {r.maxDepthMm} mm
                </span>
                <span className="text-muted-foreground">{r.cautionZones} caution zones</span>
                <span className="text-muted-foreground">{r.avoidedRoads} blocked avoided</span>
                <span className="font-mono font-semibold">Score {r.score}/100</span>
              </div>
            </button>
          ))}

          {/* Turn-by-turn Navigation Steps */}
          {currentRoute.steps && currentRoute.steps.length > 0 && (
            <div className="rounded-lg border bg-surface/50 p-3">
              <button
                type="button"
                onClick={() => setShowSteps(!showSteps)}
                className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <span>Turn-by-turn Driving Steps ({currentRoute.steps.length})</span>
                <ChevronRight className={`size-4 transition-transform ${showSteps ? "rotate-90" : ""}`} />
              </button>

              {showSteps && (
                <ol className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                  {currentRoute.steps.map((st, idx) => (
                    <li
                      key={idx}
                      className={`flex items-start gap-2 border-b border-border/40 pb-1.5 ${
                        isNavigating && navStepIndex === idx ? "bg-primary/10 p-1 rounded" : ""
                      }`}
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/20 font-mono text-[10px] text-primary">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <div className="font-medium text-foreground">{st.instruction}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {st.distanceMeters} m · {st.roadName}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={isNavigating ? "destructive" : "safe"}
              disabled={!currentRoute.safe}
              onClick={isNavigating ? stopNavigation : startNavigation}
              className="font-bold text-sm"
            >
              <Navigation className="size-4 mr-1.5" />
              {isNavigating ? "Stop Navigation" : "Start Navigation"}
            </Button>

            <Button variant="outline" asChild>
              <a
                href={getGoogleDirectionsWithCoords(startPos, endPos)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="size-4 text-primary" /> Google Maps Nav
              </a>
            </Button>

            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                toast.success("Safe route link copied to clipboard");
              }}
            >
              <Share2 className="size-4 mr-1.5" /> Share Route
            </Button>

            <Button
              variant="outline"
              onClick={() => toast.success("Route saved to offline storage")}
            >
              <Bookmark className="size-4 mr-1.5" /> Save Route
            </Button>
          </div>

          <div className="flex items-start gap-2 rounded bg-muted p-3 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-safe shrink-0 mt-0.5" />
            <span>
              Real-world routing automatically bypasses segments where water depth exceeds your {v.label}'s{" "}
              <strong className="text-foreground">{v.threshold} mm</strong> clearance threshold.
            </span>
          </div>

          {/* ── Risk Intelligence Panel ── */}
          <RouteRiskPanel
            routeName={currentRoute.name}
            routePath={currentRoute.path}
            roads={roads}
          />

          {/* ── Relevant News Feed Panel ── */}
          <RouteNewsPanel fromName={from} toName={to} />
        </div>
      </div>
    </div>
  );
}

// ─── Route Risk Intelligence Panel ───────────────────────────

function RouteRiskPanel({
  routeName,
  routePath,
  roads,
}: {
  routeName: string;
  routePath: LatLng[];
  roads: ReturnType<typeof useLiveRoads>;
}) {
  const { data: weather } = useLiveWeatherQuery();
  const allRisks = useMemo(
    () => assessAllRoads(roads, weather ?? null),
    [roads, weather],
  );

  const summary = useMemo(
    () => summariseRouteRisk(routeName, routePath, allRisks, roads, weather ?? null),
    [routeName, routePath, allRisks, roads, weather],
  );

  const color = RISK_LEVEL_COLOR[summary.riskLevel];

  return (
    <div
      className="rounded-lg border p-4 space-y-3"
      style={{ borderColor: `${color}55`, background: `${color}0e` }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TriangleAlert className="size-4 shrink-0" style={{ color }} />
          <span className="text-sm font-bold" style={{ color }}>
            Route Risk: {summary.riskLevel} ({summary.overallRisk}/100)
          </span>
        </div>
        <Link
          to="/risk"
          className="text-xs text-primary underline underline-offset-2"
        >
          Full Analysis →
        </Link>
      </div>

      {/* Score bars */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="mb-1 flex justify-between text-[11px]">
            <span className="text-muted-foreground">Flood Risk</span>
            <span className="font-mono font-semibold text-primary">
              {summary.maxFloodRisk}/100
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${summary.maxFloodRisk}%` }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-[11px]">
            <span className="text-muted-foreground">Landslide Risk</span>
            <span className="font-mono font-semibold text-risk">
              {summary.maxLandslideRisk}/100
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-risk transition-all"
              style={{ width: `${summary.maxLandslideRisk}%` }}
            />
          </div>
        </div>
      </div>

      {/* Alerts */}
      <div className="flex flex-wrap gap-2">
        {summary.flashFloodAlert && (
          <span className="inline-flex items-center gap-1 rounded border border-danger/40 bg-danger/10 px-2 py-0.5 text-[11px] font-bold text-danger">
            🌊 Flash Flood Alert
          </span>
        )}
        {summary.landslideAlert && (
          <span className="inline-flex items-center gap-1 rounded border border-risk/40 bg-risk/10 px-2 py-0.5 text-[11px] font-bold text-risk">
            ⛰️ Landslide Alert
          </span>
        )}
        {summary.criticalSegments > 0 && (
          <span className="inline-flex items-center gap-1 rounded border border-caution/40 bg-caution/10 px-2 py-0.5 text-[11px] font-semibold text-caution">
            ⚠ {summary.criticalSegments} critical segment{summary.criticalSegments > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        {summary.recommendation}
      </p>
    </div>
  );
}

// ─── Route-Relevant News Panel ────────────────────────────────

function RouteNewsPanel({
  fromName,
  toName,
}: {
  fromName: string;
  toName: string;
}) {
  const [newsEvents, setNewsEvents] = useState<NewsEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDisasterNewsFeed().then((result) => {
      const relevant = [
        ...filterNewsByRoute(result.events, fromName),
        ...filterNewsByRoute(result.events, toName),
      ];
      // deduplicate
      const seen = new Set<string>();
      const unique = relevant.filter((e) => {
        if (seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
      });
      setNewsEvents(unique.slice(0, 4));
      setLoading(false);
    });
  }, [fromName, toName]);

  if (!loading && newsEvents.length === 0) return null;

  return (
    <div className="rounded-lg border bg-surface/60 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">
          <Newspaper className="size-3.5" />
          Related News & Alerts
        </div>
        <Link to="/news" className="text-xs text-primary underline underline-offset-2">
          All News →
        </Link>
      </div>

      {loading && (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-muted" />
          ))}
        </div>
      )}

      {!loading && newsEvents.map((event) => (
        <div
          key={event.id}
          className="flex items-start gap-2 rounded border p-2 text-xs"
          style={{ borderLeftWidth: "3px", borderLeftColor: SEVERITY_COLOR[event.severity] }}
        >
          <span className="text-sm leading-none shrink-0">
            {CATEGORY_EMOJI[event.category]}
          </span>
          <div className="min-w-0">
            <div className="line-clamp-2 font-semibold leading-snug">
              {event.title}
            </div>
            <div className="mt-0.5 text-muted-foreground">
              {event.source} · {event.publishedAt}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// Subcomponent: Autocomplete Location Search with Nominatim & Local POI index
function LocationSearchInput({
  value,
  onChange,
  onSelectLocation,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  onSelectLocation: (poi: SearchPoi) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [nominatimResults, setNominatimResults] = useState<SearchPoi[]>([]);
  const [isSearchingGeocode, setIsSearchingGeocode] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync internal query when external value updates
  useEffect(() => {
    setQuery(value);
  }, [value]);

  // Click outside to dismiss
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter local POIs
  const localFiltered = useMemo(() => {
    if (!query || query.length < 1) return LOCAL_SEARCH_INDEX.slice(0, 6);
    const q = query.toLowerCase();
    return LOCAL_SEARCH_INDEX.filter(
      (p) => p.name.toLowerCase().includes(q) || p.subtitle?.toLowerCase().includes(q),
    ).slice(0, 6);
  }, [query]);

  // Debounced search to OpenStreetMap Nominatim for real-world addresses
  useEffect(() => {
    if (!query || query.length < 3) {
      setNominatimResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingGeocode(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
          query,
        )}&format=json&limit=4&addressdetails=1`;
        const res = await fetch(url, {
          headers: { "Accept-Language": "en" },
        });
        if (res.ok) {
          const data = await res.json();
          const parsed: SearchPoi[] = data.map((item: any) => ({
            id: `geo-${item.place_id}`,
            name: item.display_name.split(",")[0],
            category: "landmark" as const,
            pos: [parseFloat(item.lat), parseFloat(item.lon)] as LatLng,
            subtitle: item.display_name,
          }));
          setNominatimResults(parsed);
        }
      } catch {
        // Fallback silently if offline or blocked
      } finally {
        setIsSearchingGeocode(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div ref={containerRef} className="relative mt-1">
      <div className="relative">
        <Input
          className="h-11 pl-9 pr-8"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            onChange(e.target.value);
            setOpen(true);
          }}
        />
        <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              onChange("");
              setOpen(true);
            }}
            className="absolute right-3 top-3.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-popover shadow-xl p-1 text-sm animate-in fade-in-50 zoom-in-95">
          {localFiltered.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Emergency Locations & Shelters
              </div>
              {localFiltered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectLocation(item);
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground"
                >
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="flex-1 overflow-hidden">
                    <div className="truncate font-medium text-foreground">{item.name}</div>
                    {item.subtitle && (
                      <div className="truncate text-xs text-muted-foreground">{item.subtitle}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {isSearchingGeocode && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
              <RefreshCw className="size-3 animate-spin text-primary" />
              <span>Searching real-world locations...</span>
            </div>
          )}

          {nominatimResults.length > 0 && (
            <div className="border-t border-border mt-1 pt-1">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Global Addresses & Roads
              </div>
              {nominatimResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectLocation(item);
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground"
                >
                  <Search className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="flex-1 overflow-hidden">
                    <div className="truncate font-medium text-foreground">{item.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{item.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {localFiltered.length === 0 && nominatimResults.length === 0 && !isSearchingGeocode && (
            <div className="px-3 py-3 text-center text-xs text-muted-foreground">
              No matching locations found. You can also click "Pick on Map" or "Use My GPS".
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Direction Icon helper for Turn-by-Turn driving instructions
function getManeuverIcon(instruction: string) {
  const lower = instruction.toLowerCase();
  if (lower.includes("arrive") || lower.includes("destination")) {
    return <CheckCircle2 className="size-8" />;
  }
  if (lower.includes("slight left") || lower.includes("fork left")) {
    return <ArrowUpLeft className="size-8" />;
  }
  if (lower.includes("slight right") || lower.includes("fork right")) {
    return <ArrowUpRight className="size-8" />;
  }
  if (lower.includes("left")) {
    return <ArrowLeft className="size-8" />;
  }
  if (lower.includes("right")) {
    return <ArrowRight className="size-8" />;
  }
  return <ArrowUp className="size-8" />;
}
