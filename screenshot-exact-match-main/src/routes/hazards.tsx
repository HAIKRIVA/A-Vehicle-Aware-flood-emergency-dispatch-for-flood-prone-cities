import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, Camera, ExternalLink, Compass } from "lucide-react";
import { FloodMap } from "@/components/map/FloodMap";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HAZARDS, HAZARD_TYPES, ROADS, VEHICLES, type Hazard } from "@/lib/data";
import { getGoogleMapsUrl, getGoogleStreetViewUrl } from "@/lib/map-settings";
import { useLiveHazards, useLiveRoads } from "@/lib/use-backend";

export const Route = createFileRoute("/hazards")({
  head: () => ({
    meta: [
      { title: "Hazard Intelligence — AquaRoute" },
      { name: "description", content: "Hidden underwater hazards detected by drones, CCTV, sensors and elevation models." },
      { property: "og:title", content: "Hazard Intelligence — AquaRoute" },
      { property: "og:description", content: "Understand submerged dangers before you cross flooded streets." },
    ],
  }),
  component: Hazards,
});

const CONF_COLOR = { Verified: "var(--danger)", Likely: "var(--risk)", Possible: "var(--caution)" };

function Hazards() {
  const hazards = useLiveHazards();
  const roads = useLiveRoads();
  const [type, setType] = useState("all");
  const [conf, setConf] = useState("all");
  const [vehicle, setVehicle] = useState("car");
  const list = hazards.filter((h) => (type === "all" || h.type === type) && (conf === "all" || h.confidence === conf));
  const [selId, setSelId] = useState(hazards[0]?.id || HAZARDS[0].id);
  const sel = hazards.find((h) => h.id === selId) ?? hazards[0] ?? HAZARDS[0];
  const v = VEHICLES.find((x) => x.id === vehicle)!;

  return (
    <div>
      <PageHeader title="Hazard Intelligence" subtitle="Hidden dangers beneath floodwater."><Updated /></PageHeader>
      <div className="flex flex-wrap gap-2 border-b px-4 py-3 md:px-6">
        <Select value={type} onValueChange={setType}><SelectTrigger className="h-11 w-56"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All hazard types</SelectItem>{HAZARD_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
        <Select value={conf} onValueChange={setConf}><SelectTrigger className="h-11 w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All confidence</SelectItem>{["Verified", "Likely", "Possible"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="grid gap-4 p-4 md:px-6 xl:grid-cols-[1fr_440px]">
        <div className="space-y-4">
          <div className="panel h-[360px] overflow-hidden md:h-[440px]">
            <FloodMap roads={roads} center={sel.pos} zoom={14} selectedId={sel.id} onSelect={(s) => setSelId(s.id)}
              markers={list.map((h) => ({ id: h.id, kind: "drone", pos: h.pos, label: h.type }))} />
          </div>
          <RiskProfile hazard={sel} vehicle={v} onVehicle={setVehicle} />
        </div>
        <div className="space-y-3">
          {list.map((h) => (
            <button key={h.id} onClick={() => setSelId(h.id)} className={`panel flex w-full gap-3 p-3 text-left ${selId === h.id ? "ring-2 ring-primary" : ""}`}>
              <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded bg-muted text-muted-foreground">
                <Camera className="size-5" /><span className="mt-1 text-[10px]">{h.source.split(" ")[0]}</span>
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex items-center gap-2"><AlertTriangle className="size-4 text-risk" /><span className="font-semibold">{h.type}</span></div>
                <div className="text-muted-foreground">{h.location}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge color={CONF_COLOR[h.confidence]}>{h.confidence}</StatusBadge>
                  <span className="font-mono text-xs">{h.depth} mm</span>
                  <span className="text-xs text-muted-foreground">{h.source} · {h.updated}</span>
                </div>
                <div className="mt-1 text-xs">Unsafe for: {VEHICLES.filter((x) => x.threshold < h.depth).map((x) => x.label).slice(0, 4).join(", ") || "None"}</div>
                <div className="mt-1 text-xs text-caution">{h.action}</div>
              </div>
            </button>
          ))}
          {!list.length && <p className="text-muted-foreground">No hazards match these filters.</p>}
        </div>
      </div>
    </div>
  );
}

function RiskProfile({ hazard, vehicle, onVehicle }: { hazard: Hazard; vehicle: (typeof VEHICLES)[number]; onVehicle: (v: string) => void }) {
  const max = 800;
  const H = 180;
  const y = (mm: number) => 40 + (mm / max) * (H - 50);
  const unsafe = hazard.depth > vehicle.threshold;
  return (
    <div className="panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Street Risk Profile</h2>
        <div className="flex flex-wrap gap-1">
          {["pedestrian", "car", "rescue"].map((id) => (
            <Button key={id} size="sm" variant={vehicle.id === id ? "default" : "outline"} onClick={() => onVehicle(id)}>{VEHICLES.find((x) => x.id === id)!.label}</Button>
          ))}
        </div>
      </div>
      <svg viewBox="0 0 600 200" className="mt-3 w-full" role="img" aria-label="Side view of road with water depth">
        <rect x="0" y={H - (y(hazard.depth) - 40)} width="600" height={y(hazard.depth) - 40} fill="var(--flood)" opacity="0.35" />
        <path d={`M0 ${H} L220 ${H} L250 ${H + 15} L330 ${H + 15} L360 ${H} L600 ${H}`} stroke="var(--muted-foreground)" strokeWidth="4" fill="none" />
        <rect x="270" y={H - 10} width="40" height="20" fill="var(--danger)" opacity="0.8" />
        <text x="290" y={H - 16} fill="var(--danger)" fontSize="12" textAnchor="middle">{hazard.type}</text>
        <line x1="0" x2="600" y1={H - (y(vehicle.threshold) - 40)} y2={H - (y(vehicle.threshold) - 40)} stroke="var(--safe)" strokeDasharray="6 6" strokeWidth="2" />
        <text x="8" y={H - (y(vehicle.threshold) - 40) - 6} fill="var(--safe)" fontSize="12">Safe threshold {vehicle.threshold} mm</text>
        <text x="592" y={H - (y(hazard.depth) - 40) - 6} fill="var(--flood)" fontSize="12" textAnchor="end">Water {hazard.depth} mm</text>
      </svg>
      <p className={`mt-2 rounded p-3 font-semibold ${unsafe ? "bg-danger/15 text-danger" : "bg-safe/15 text-safe"}`}>
        Your vehicle threshold: {vehicle.threshold} mm. Detected depth: {hazard.depth} mm. {unsafe ? "Do not cross." : "Cross with caution."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <a href={getGoogleMapsUrl(hazard.pos[0], hazard.pos[1])} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5 text-primary" /> View on Google Maps
          </a>
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href={getGoogleStreetViewUrl(hazard.pos[0], hazard.pos[1])} target="_blank" rel="noopener noreferrer">
            <Compass className="size-3.5 text-caution" /> Street View 360°
          </a>
        </Button>
      </div>
    </div>
  );
}
