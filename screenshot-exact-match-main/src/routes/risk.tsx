import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import {
  ShieldAlert,
  Mountain,
  Droplets,
  AlertTriangle,
  TrendingUp,
  Map,
  Route as RouteIcon,
  Info,
  Layers,
  Thermometer,
  Wind,
  Filter,
  ArrowUpDown,
} from "lucide-react";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { FloodMap } from "@/components/map/FloodMap";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLiveRoads } from "@/lib/use-backend";
import { useLiveWeatherQuery } from "@/lib/use-backend";
import {
  assessAllRoads,
  TOPO_POINTS,
  RISK_LEVEL_COLOR,
  riskLevelFromScore,
  type RoadRiskResult,
  type RiskLevel,
} from "@/lib/risk-engine";
import { getGoogleMapsUrl } from "@/lib/map-settings";
import { VEHICLES } from "@/lib/data";

export const Route = createFileRoute("/risk")({
  head: () => ({
    meta: [
      { title: "Risk Intelligence — AquaRoute" },
      {
        name: "description",
        content:
          "Real-time flood and landslide risk scores for all monitored roads and routes, powered by weather, water depth, and topological analysis.",
      },
      { property: "og:title", content: "Risk Intelligence — AquaRoute" },
    ],
  }),
  component: RiskDashboard,
});

const RISK_LEVELS: Array<RiskLevel | "All"> = [
  "All",
  "Extreme",
  "Severe",
  "High",
  "Moderate",
  "Low",
  "Minimal",
];

function RiskBar({
  value,
  max = 100,
  color,
  label,
}: {
  value: number;
  max?: number;
  color: string;
  label?: string;
}) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1">
      {label && (
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-mono font-semibold" style={{ color }}>
            {value}
          </span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}

function RiskCard({
  result,
  selected,
  onClick,
}: {
  result: RoadRiskResult;
  selected: boolean;
  onClick: () => void;
}) {
  const color = RISK_LEVEL_COLOR[result.riskLevel];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`panel w-full p-4 text-left transition-shadow hover:shadow-md ${
        selected ? "ring-2 ring-primary" : ""
      }`}
      style={{ borderLeft: `4px solid ${color}` }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold">{result.roadName}</h3>
          <div className="mt-0.5 flex items-center gap-2">
            <StatusBadge color={color}>{result.riskLevel}</StatusBadge>
            <span className="font-mono text-xs text-muted-foreground">
              {result.waterDepthMm} mm depth
            </span>
          </div>
        </div>
        <div
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-black"
          style={{ background: `${color}22`, color }}
        >
          {result.compositeRisk}
        </div>
      </div>

      {/* Risk bars */}
      <div className="mt-3 space-y-2">
        <RiskBar
          value={result.floodRiskScore}
          color="#0ea5e9"
          label="Flood Risk"
        />
        <RiskBar
          value={result.landslideRiskScore}
          color="#f97316"
          label="Landslide Risk"
        />
      </div>

      {/* Predicted rise */}
      {result.predictedRise > 0 && (
        <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-caution">
          <TrendingUp className="size-3.5" />
          +{result.predictedRise} mm rise predicted in 30 min
        </div>
      )}

      {/* Vehicle warning */}
      {result.unsafeForVehicles.length > 0 && (
        <div className="mt-2 rounded bg-danger/10 px-2 py-1 text-xs text-danger">
          ⚠ Unsafe for: {result.unsafeForVehicles.slice(0, 3).join(", ")}
          {result.unsafeForVehicles.length > 3
            ? ` +${result.unsafeForVehicles.length - 3} more`
            : ""}
        </div>
      )}
    </button>
  );
}

function DetailPanel({ result }: { result: RoadRiskResult }) {
  const color = RISK_LEVEL_COLOR[result.riskLevel];

  return (
    <div className="space-y-5">
      {/* Summary banner */}
      <div
        className="rounded-lg p-4"
        style={{ background: `${color}18`, border: `1px solid ${color}40` }}
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-5" style={{ color }} />
          <span className="font-bold" style={{ color }}>
            {result.riskLevel} Risk — Score {result.compositeRisk}/100
          </span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {result.recommendation}
        </p>
      </div>

      {/* Metric grid */}
      <div className="grid grid-cols-2 gap-3">
        {[
          {
            label: "Flood Risk",
            value: `${result.floodRiskScore}/100`,
            icon: Droplets,
            color: "#0ea5e9",
          },
          {
            label: "Landslide Risk",
            value: `${result.landslideRiskScore}/100`,
            icon: Mountain,
            color: "#f97316",
          },
          {
            label: "Water Depth",
            value: `${result.waterDepthMm} mm`,
            icon: Droplets,
            color: "#0284c7",
          },
          {
            label: "Predicted Rise",
            value: result.predictedRise > 0 ? `+${result.predictedRise} mm` : "Stable",
            icon: TrendingUp,
            color: result.predictedRise > 10 ? "#f97316" : "#10b981",
          },
        ].map((m) => (
          <div key={m.label} className="panel p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <m.icon className="size-3.5" style={{ color: m.color }} />
              {m.label}
            </div>
            <div
              className="mt-1 font-mono text-lg font-bold"
              style={{ color: m.color }}
            >
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* Flood factors */}
      {result.floodFactors.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Droplets className="size-3.5 text-primary" /> Flood Risk Factors
          </h4>
          <ul className="space-y-1.5">
            {result.floodFactors.map((f) => (
              <li
                key={f}
                className="flex items-start gap-2 rounded bg-primary/8 px-2.5 py-1.5 text-xs"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-primary" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Landslide factors */}
      {result.landslideFactors.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Mountain className="size-3.5 text-risk" /> Landslide Risk Factors
          </h4>
          <ul className="space-y-1.5">
            {result.landslideFactors.map((f) => (
              <li
                key={f}
                className="flex items-start gap-2 rounded bg-risk/8 px-2.5 py-1.5 text-xs"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-risk" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Vehicle safety */}
      {result.unsafeForVehicles.length > 0 && (
        <div className="rounded-lg border border-danger/30 bg-danger/8 p-3">
          <p className="mb-1.5 text-xs font-bold text-danger">
            ⚠ Unsafe for these vehicle types:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {result.unsafeForVehicles.map((v) => (
              <span
                key={v}
                className="rounded border border-danger/30 bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger"
              >
                {v}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="grid gap-2">
        <Button asChild>
          <Link to="/plan" search={{ to: result.roadName }}>
            <RouteIcon className="size-4" /> Calculate Safe Alternative
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/map">
            <Map className="size-4" /> View on Live Map
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/news">
            <Info className="size-4" /> Check Related News
          </Link>
        </Button>
      </div>
    </div>
  );
}

export default function RiskDashboard() {
  const roads = useLiveRoads();
  const { data: weather } = useLiveWeatherQuery();
  const [filterLevel, setFilterLevel] = useState<RiskLevel | "All">("All");
  const [sortBy, setSortBy] = useState<"composite" | "flood" | "landslide">("composite");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const allRisks = useMemo(
    () => assessAllRoads(roads, weather ?? null),
    [roads, weather],
  );

  const filtered = useMemo(() => {
    let list =
      filterLevel === "All"
        ? allRisks
        : allRisks.filter((r) => r.riskLevel === filterLevel);

    if (sortBy === "composite") list = [...list].sort((a, b) => b.compositeRisk - a.compositeRisk);
    else if (sortBy === "flood") list = [...list].sort((a, b) => b.floodRiskScore - a.floodRiskScore);
    else list = [...list].sort((a, b) => b.landslideRiskScore - a.landslideRiskScore);

    return list;
  }, [allRisks, filterLevel, sortBy]);

  const selected = selectedId ? allRisks.find((r) => r.roadId === selectedId) : null;

  const mapMarkers = useMemo(
    () =>
      TOPO_POINTS.filter((t) => t.landslideZone).map((t, i) => ({
        id: `ls-${i}`,
        kind: "drone" as const,
        pos: t.pos,
        label: `Landslide Zone (slope: ${t.slopeDeg}°, saturation: ${Math.round(t.soilSaturation * 100)}%)`,
        info: `Elevation: ${t.elevationM}m · Drainage: ${t.drainageClass}`,
      })),
    [],
  );

  const selectedRoad = selected
    ? roads.find((r) => r.id === selected.roadId)
    : null;

  const extremeCount = allRisks.filter((r) => r.riskLevel === "Extreme").length;
  const severeCount = allRisks.filter((r) => r.riskLevel === "Severe").length;
  const landslideHigh = allRisks.filter((r) => r.landslideRiskScore >= 50).length;
  const avgRisk = Math.round(allRisks.reduce((s, r) => s + r.compositeRisk, 0) / allRisks.length);

  return (
    <div>
      <PageHeader
        title="Risk Intelligence"
        subtitle="Real-time flood & landslide risk — weather, water depth, and topological data combined."
      >
        <Updated />
      </PageHeader>

      {/* Weather context bar */}
      {weather && (
        <div className="flex flex-wrap items-center gap-4 border-b bg-surface/60 px-4 py-2 text-xs md:px-6">
          <span className="flex items-center gap-1.5 font-semibold">
            <Thermometer className="size-3.5 text-primary" />
            {weather.temperature}°C
          </span>
          <span className="flex items-center gap-1.5">
            <Droplets className="size-3.5 text-flood" />
            {weather.precipitation} mm/h rain
          </span>
          <span className="flex items-center gap-1.5">
            <Wind className="size-3.5 text-muted-foreground" />
            {weather.condition}
          </span>
          <StatusBadge
            color={
              weather.floodRiskLevel === "Extreme"
                ? "#ef4444"
                : weather.floodRiskLevel === "Severe"
                ? "#f97316"
                : weather.floodRiskLevel === "Moderate"
                ? "#eab308"
                : "#10b981"
            }
          >
            Flood Risk: {weather.floodRiskLevel}
          </StatusBadge>
        </div>
      )}

      {/* Stats Strip */}
      <div className="border-b bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px md:grid-cols-4">
          {[
            ["Extreme Risk Roads", extremeCount, "text-danger"],
            ["Severe Risk Roads", severeCount, "text-risk"],
            ["Landslide High Risk", landslideHigh, "text-caution"],
            ["City Avg Risk Score", `${avgRisk}/100`, "text-foreground"],
          ].map(([label, value, cls]) => (
            <div key={label as string} className="px-5 py-4">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {label}
              </div>
              <div className={`mt-1 font-mono text-xl font-bold ${cls}`}>
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 md:px-6">
        <Filter className="size-4 text-muted-foreground" />
        <Select
          value={filterLevel}
          onValueChange={(v) => setFilterLevel(v as RiskLevel | "All")}
        >
          <SelectTrigger className="h-9 w-44">
            <SelectValue placeholder="Filter by level" />
          </SelectTrigger>
          <SelectContent>
            {RISK_LEVELS.map((l) => (
              <SelectItem key={l} value={l}>
                {l === "All" ? "All risk levels" : l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <ArrowUpDown className="size-4" /> Sort:
        </div>
        {[
          ["composite", "Composite"],
          ["flood", "Flood"],
          ["landslide", "Landslide"],
        ].map(([val, label]) => (
          <Button
            key={val}
            size="sm"
            variant={sortBy === val ? "default" : "outline"}
            onClick={() => setSortBy(val as typeof sortBy)}
          >
            {label}
          </Button>
        ))}

        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} of {allRisks.length} roads
        </span>
      </div>

      {/* Main layout */}
      <div className="grid gap-4 p-4 md:px-6 xl:grid-cols-[1fr_420px]">
        {/* Map + Risk List */}
        <div className="space-y-4">
          {/* Map */}
          <div className="panel h-[320px] overflow-hidden md:h-[400px]">
            <FloodMap
              roads={roads}
              markers={mapMarkers}
              selectedId={selectedId ?? undefined}
              showDepth
              center={
                selectedRoad
                  ? selectedRoad.path[Math.floor(selectedRoad.path.length / 2)]
                  : undefined
              }
              zoom={13}
              onSelect={(s) => setSelectedId(s.id)}
            />
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-surface/50 px-3 py-2 text-xs">
            <Layers className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground font-semibold">Risk Legend:</span>
            {(["Extreme", "Severe", "High", "Moderate", "Low"] as RiskLevel[]).map(
              (level) => (
                <span key={level} className="flex items-center gap-1">
                  <span
                    className="inline-block size-2.5 rounded-full"
                    style={{ background: RISK_LEVEL_COLOR[level] }}
                  />
                  {level}
                </span>
              ),
            )}
            <span className="flex items-center gap-1 text-risk">
              <Mountain className="size-3.5" /> Orange pins = Landslide zones
            </span>
          </div>

          {/* Road risk cards */}
          <div className="space-y-2">
            {filtered.map((r) => (
              <RiskCard
                key={r.roadId}
                result={r}
                selected={selectedId === r.roadId}
                onClick={() =>
                  setSelectedId((id) => (id === r.roadId ? null : r.roadId))
                }
              />
            ))}
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No roads match this filter.
              </p>
            )}
          </div>
        </div>

        {/* Detail panel */}
        <div className="xl:sticky xl:top-20 xl:self-start">
          {selected ? (
            <div className="panel p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold">Risk Detail</h2>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedId(null)}
                >
                  ✕
                </Button>
              </div>
              <DetailPanel result={selected} />
            </div>
          ) : (
            <div className="panel p-6 text-center text-muted-foreground">
              <ShieldAlert className="mx-auto mb-3 size-10 opacity-30" />
              <p className="font-semibold">Select a road to view</p>
              <p className="mt-1 text-sm">
                detailed flood &amp; landslide risk analysis
              </p>
            </div>
          )}

          {/* Topological info box */}
          <div className="panel mt-4 p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold">
              <Mountain className="size-4 text-risk" /> Topological Layer
            </h3>
            <p className="text-xs text-muted-foreground">
              Risk scores combine real-time water depth with DEM elevation
              (metres ASL), slope gradient (degrees), soil saturation (0–100%),
              drainage class, and mapped landslide zones from the Geological
              Survey of India.
            </p>
            <div className="mt-3 space-y-1.5 text-xs">
              {[
                ["Landslide zones monitored", TOPO_POINTS.filter((t) => t.landslideZone).length],
                ["Topo sample points", TOPO_POINTS.length],
                ["High-slope zones (>15°)", TOPO_POINTS.filter((t) => t.slopeDeg > 15).length],
                ["Poor drainage zones", TOPO_POINTS.filter((t) => t.drainageClass === "Poor").length],
              ].map(([label, val]) => (
                <div key={label as string} className="flex justify-between">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-mono font-semibold">{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
