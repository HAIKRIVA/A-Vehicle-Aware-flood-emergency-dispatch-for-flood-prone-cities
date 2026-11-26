import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Users,
  Truck,
  MapPin,
  Video,
  CheckCircle2,
  Route as RouteIcon,
  Share2,
  LifeBuoy,
  UserPlus,
  AlertTriangle,
  ExternalLink,
  Compass,
  Phone,
  MessageSquare,
  Camera,
  TrendingUp,
  TrendingDown,
  Clock,
  BellRing,
  Droplets,
  RefreshCw,
  Send,
  ShieldAlert,
  Download,
  PlusCircle,
  Table,
  Bot,
  Sparkles,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { FloodMap } from "@/components/map/FloodMap";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { INCIDENTS, POIS, ROADS, type Incident, type IncidentStatus } from "@/lib/data";
import { getGoogleMapsUrl, getGoogleStreetViewUrl } from "@/lib/map-settings";
import { useLiveIncidents, useLiveRoads, useLiveReports, backendActions } from "@/lib/use-backend";
import { GpsCameraModal, type GpsLocationData } from "@/components/GpsCameraModal";
import { exportIncidentsToPdf, exportIncidentsToCsv } from "@/lib/export-reports";
import { analyzeIncidentWithAi, generateAiSituationReport } from "@/lib/ai-service";
import {
  getAllWaterTrends,
  simulateWaterLevelChange,
  formatWaterLevelBroadcastMessage,
  getWhatsAppShareUrl,
  getSmsShareUrl,
  type WaterTrendInfo,
} from "@/lib/water-monitor";

export const Route = createFileRoute("/responder")({
  head: () => ({
    meta: [
      { title: "Emergency Responder Dashboard — AquaRoute" },
      { name: "description", content: "Operations center for rescue teams: incidents, rescue corridors, CCTV and mission details." },
      { property: "og:title", content: "Emergency Responder Dashboard — AquaRoute" },
      { property: "og:description", content: "Coordinate flood rescue operations in real time." },
    ],
  }),
  component: Responder,
});

const PRI = { P1: "var(--danger)", P2: "var(--risk)", P3: "var(--caution)" };
const ST: Record<IncidentStatus, string> = { New: "var(--danger)", Assigned: "var(--risk)", "En Route": "var(--caution)", "On Site": "var(--primary)", Resolved: "var(--safe)" };

function Responder() {
  const items = useLiveIncidents();
  const roads = useLiveRoads();
  const reports = useLiveReports();
  const [pri, setPri] = useState<"All" | "P1" | "P2" | "P3">("All");
  const [selId, setSelId] = useState(items[0]?.id || INCIDENTS[0].id);
  const [corridor, setCorridor] = useState(false);
  const [selectedPhotoModal, setSelectedPhotoModal] = useState<string | null>(null);
  const [gpsCameraOpen, setGpsCameraOpen] = useState(false);
  const [waterTrends, setWaterTrends] = useState<WaterTrendInfo[]>(() => getAllWaterTrends());
  const [commLogs, setCommLogs] = useState<string[]>([
    "14:52 Dispatch: incident logged",
    "14:54 Control: corridor check requested",
    "14:57 Team Charlie: acknowledged",
  ]);

  // New Incident Creation Modal State
  const [newIncidentModalOpen, setNewIncidentModalOpen] = useState(false);
  const [newType, setNewType] = useState("Trapped vehicle with passengers");
  const [newPriority, setNewPriority] = useState<"P1" | "P2" | "P3">("P1");
  const [newLocation, setNewLocation] = useState("Riverside Road near Bridge");
  const [newPeople, setNewPeople] = useState(2);
  const [newVehicle, setNewVehicle] = useState("Heavy Rescue Truck");
  const [newDepth, setNewDepth] = useState(480);
  const [newGpsPhoto, setNewGpsPhoto] = useState<string>("");
  const [newGpsPos, setNewGpsPos] = useState<[number, number]>([19.022, 72.848]);
  const [newIncidentGpsModalOpen, setNewIncidentGpsModalOpen] = useState(false);

  const sel = items.find((i) => i.id === selId) || items[0] || INCIDENTS[0];
  const list = items.filter((i) => pri === "All" || i.priority === pri);

  const upd = (patch: Partial<Incident>, msg: string) => {
    backendActions.updateIncident(selId, patch);
    toast.success(msg);
  };

  // Broadcast flood rise/lower alert to citizens on WhatsApp
  function handleBroadcastWhatsApp(trend: WaterTrendInfo) {
    const msg = formatWaterLevelBroadcastMessage(trend);
    const url = getWhatsAppShareUrl("", msg);
    window.open(url, "_blank", "noopener,noreferrer");
    toast.success(`WhatsApp advisory broadcast generated for ${trend.roadName}`);
  }

  // Simulate water level change
  function handleSimulateLevel(roadId: string, delta: number) {
    const updatedTrend = simulateWaterLevelChange(roadId, delta);
    setWaterTrends(getAllWaterTrends());
    toast.info(
      `${updatedTrend.roadName}: ${delta > 0 ? "Rise" : "Recede"} by ${Math.abs(delta)} mm applied. Alert generated!`
    );
  }

  // AI Tactical Copilot (Nemotron 3 Ultra)
  const [aiPlan, setAiPlan] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  async function handleRunAiTriage() {
    if (!sel) return;
    setAiLoading(true);
    try {
      const res = await analyzeIncidentWithAi(sel, roads);
      setAiPlan(res);
      toast.success("AI tactical directive generated by Nemotron 3 Ultra!");
    } catch (err: any) {
      toast.error("AI Triage Notice: " + (err.message || "Failed"));
    } finally {
      setAiLoading(false);
    }
  }

  // Handle GPS Camera Photo captured by field responder for active incident
  const handleGpsPhotoCaptured = (photoUrl: string, gps: GpsLocationData, notes?: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    backendActions.updateIncident(selId, {
      photoUrl,
      timestamp: `${timeStr} · GPS [${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}]`,
      notes: notes || sel.notes,
    });

    setCommLogs((prev) => [
      `${timeStr} Field Team: GPS Camera verified photo uploaded at [${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}]`,
      ...prev,
    ]);

    toast.success(`GPS camera photo uploaded for Incident #${selId}!`);
  };

  // Handle GPS photo for new incident creation
  const handleNewIncidentGpsPhoto = (photoUrl: string, gps: GpsLocationData) => {
    setNewGpsPhoto(photoUrl);
    setNewGpsPos([gps.lat, gps.lng]);
    if (gps.address) {
      setNewLocation(gps.address);
    } else {
      setNewLocation(`GPS [${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}]`);
    }
    toast.success("GPS photo attached with live coordinates!");
  };

  // Submit new field incident
  const handleSubmitNewIncident = () => {
    const newId = `INC-${Math.floor(2050 + Math.random() * 900)}`;
    const newInc: Incident = {
      id: newId,
      priority: newPriority,
      type: newType,
      location: newLocation,
      pos: newGpsPos,
      people: Number(newPeople) || 0,
      vehicle: newVehicle,
      team: "Alpha",
      status: "New",
      depth: Number(newDepth) || 300,
      photoUrl: newGpsPhoto || undefined,
      timestamp: `Just now · GPS [${newGpsPos[0].toFixed(4)}, ${newGpsPos[1].toFixed(4)}]`,
    };

    backendActions.addIncident(newInc);
    setSelId(newId);
    setNewIncidentModalOpen(false);
    setNewGpsPhoto("");
    toast.success(`Incident #${newId} logged with GPS evidence and assigned!`);
  };

  const kpis = [
    ["Active Critical Incidents", items.filter((i) => i.priority === "P1" && i.status !== "Resolved").length, "text-danger"],
    ["Citizen Reports Pending", reports.filter((r) => r.status !== "Resolved").length, "text-caution"],
    ["Roads Impassable", roads.filter((r) => r.depth >= 450).length, "text-risk"],
    ["Rescue Teams Deployed", 4, "text-safe"],
    ["Offline Nodes Active", 3, "text-caution"],
    ["Live Map Feeds", "Active", "text-foreground"],
  ];
  const nearest = POIS.find((p) => p.kind === "hospital")!;
  const markers = [
    ...list.map((i) => ({ id: i.id, kind: "incident", pos: i.pos, label: `${i.id} · ${i.type}` })),
    ...POIS.filter((p) => ["team", "hospital", "shelter", "fire"].includes(p.kind)).map((p) => ({ id: p.id, kind: p.kind, pos: p.pos, label: p.name })),
  ];

  return (
    <div>
      <PageHeader title="Emergency Operations" subtitle="Authorized emergency teams and field responders only.">
        <div className="flex flex-wrap items-center gap-2">
          {/* Export Operations Dispatch Summary */}
          <Button
            size="sm"
            variant="outline"
            className="font-semibold border-primary/40 text-primary hover:bg-primary/10"
            onClick={() => {
              exportIncidentsToPdf(list);
              toast.success(`Exported ${list.length} incidents to operations PDF report`);
            }}
            title="Export current incidents summary as PDF"
          >
            <Download className="size-4 mr-1.5" /> Export PDF
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="font-semibold"
            onClick={() => {
              exportIncidentsToCsv(list);
              toast.success(`Exported ${list.length} incidents to CSV`);
            }}
            title="Export current incidents as CSV"
          >
            <Table className="size-4 mr-1.5" /> CSV
          </Button>

          {/* Quick GPS Camera Trigger in Responders Header */}
          <Button
            size="sm"
            className="font-semibold shadow-sm"
            onClick={() => setGpsCameraOpen(true)}
            title="Take a live GPS camera photo and stamp coordinates"
          >
            <Camera className="size-4 mr-1.5" /> GPS Camera Photo
          </Button>
          <Updated text="28 seconds ago" />
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map(([l, v, c]) => (
          <div key={l as string} className="bg-surface p-4">
            <div className="text-xs text-muted-foreground">{l}</div>
            <div suppressHydrationWarning className={`font-mono text-2xl font-semibold ${c}`}>{v}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 p-4 xl:grid-cols-[330px_1fr_390px]">
        {/* Incident Queue Column */}
        <section aria-label="Incident queue" className="space-y-2">
          <div className="flex items-center justify-between gap-1">
            <div className="flex gap-1">
              {(["All", "P1", "P2", "P3"] as const).map((p) => (
                <Button key={p} size="sm" variant={pri === p ? "default" : "outline"} onClick={() => setPri(p)}>
                  {p}
                </Button>
              ))}
            </div>
            <Button
              size="sm"
              variant="outline"
              className="text-xs font-semibold"
              onClick={() => setNewIncidentModalOpen(true)}
              title="Log a new field incident with GPS camera photo"
            >
              <PlusCircle className="size-3.5 mr-1" /> Log Incident
            </Button>
          </div>

          {list.map((i) => (
            <button
              key={i.id}
              onClick={() => setSelId(i.id)}
              className={`panel block w-full p-3 text-left text-sm ${selId === i.id ? "ring-2 ring-primary" : ""}`}
              style={{ borderLeft: `5px solid ${PRI[i.priority]}` }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold">{i.priority} · {i.id}</span>
                <StatusBadge color={ST[i.status]}>{i.status}</StatusBadge>
              </div>
              <div className="mt-1 font-semibold">{i.type}</div>
              <div className="flex items-center gap-1 text-muted-foreground">
                <MapPin className="size-3.5" />{i.location}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                <span><Users className="inline size-3" /> {i.people}</span>
                <span><Truck className="inline size-3" /> {i.vehicle}</span>
                <span>Team: {i.team}</span>
                {i.photoUrl && <span className="text-primary font-bold">📷 GPS Photo</span>}
              </div>
            </button>
          ))}
        </section>

        {/* Map Center Column */}
        <div className="panel h-[420px] overflow-hidden xl:h-auto xl:min-h-[640px]">
          <FloodMap
            roads={roads}
            center={sel.pos}
            zoom={14}
            markers={markers}
            selectedId={sel.id}
            onSelect={(s) => items.some((i) => i.id === s.id) && setSelId(s.id)}
            routes={corridor ? [{ id: "c", path: [[19.01, 72.85], [19.02, 72.86], sel.pos], color: "var(--safe)", active: true }] : []}
          />
        </div>

        {/* Mission Details Column */}
        <section aria-label="Mission details" className="panel space-y-4 p-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-muted-foreground">{sel.id} · {sel.priority}</span>
              {sel.isSosAlert && (
                <span className="inline-flex items-center gap-1 rounded bg-danger/15 px-2 py-0.5 text-xs font-bold text-danger animate-pulse">
                  <ShieldAlert className="size-3" /> SOS DISTRESS
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold">{sel.type}</h2>
            <p className="text-sm text-muted-foreground">{sel.people} people involved at {sel.location}.</p>
          </div>

          {/* Water level trend & rate banner */}
          <div className="rounded-lg border bg-surface/60 p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5 text-flood">
                <Droplets className="size-3.5" /> Water Level Dynamics:
              </span>
              <span
                className={`flex items-center gap-1 font-bold ${
                  sel.waterTrend === "Rising"
                    ? "text-danger"
                    : sel.waterTrend === "Falling"
                      ? "text-safe"
                      : "text-muted-foreground"
                }`}
              >
                {sel.waterTrend === "Rising" ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                {sel.waterTrend || "Rising"} ({sel.depth} mm)
              </span>
            </div>
            {sel.rateOfChange && (
              <p className="text-[11px] text-muted-foreground">{sel.rateOfChange}</p>
            )}
          </div>

          {/* ─────────────────────────────────────────────────────────────
              GPS CAMERA FIELD PHOTO ATTACHMENT SECTION
          ───────────────────────────────────────────────────────────── */}
          {sel.photoUrl ? (
            <div className="space-y-1.5 rounded-lg border bg-surface/50 p-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-primary">
                  <Camera className="size-3.5" /> Verified Flood Photo from Scene
                </span>
                <span className="rounded bg-safe/15 px-1.5 py-0.5 text-[10px] font-bold text-safe">
                  GPS VERIFIED
                </span>
              </div>
              <div
                className="relative cursor-pointer overflow-hidden rounded-lg border bg-black/10 group"
                onClick={() => setSelectedPhotoModal(sel.photoUrl || null)}
              >
                <img
                  src={sel.photoUrl}
                  alt="Incident flood scene"
                  className="h-36 w-full object-cover transition-transform group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="rounded bg-black/80 px-2.5 py-1 text-xs text-white">Click to Enlarge</span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                <span className="font-mono text-[10px] truncate max-w-[220px]">
                  {sel.timestamp || "Live GPS Verified"}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-[11px] text-primary hover:text-primary p-0"
                  onClick={() => setGpsCameraOpen(true)}
                >
                  <RefreshCw className="size-3 mr-1" /> Retake
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-3 text-center space-y-2">
              <div className="text-xs font-semibold text-foreground flex items-center justify-center gap-1.5">
                <Camera className="size-4 text-primary" /> GPS Camera Field Verification
              </div>
              <p className="text-[11px] text-muted-foreground">
                Capture live flood ground truth with GPS watermark &amp; coordinates.
              </p>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs font-semibold"
                onClick={() => setGpsCameraOpen(true)}
              >
                <Camera className="size-3.5 mr-1.5" /> Take Live GPS Photo
              </Button>
            </div>
          )}

          {sel.notes && (
            <div className="rounded-lg border bg-muted/40 p-2.5 text-xs">
              <strong className="text-foreground">Field Responder Notes:</strong>
              <p className="mt-1 text-muted-foreground">{sel.notes}</p>
            </div>
          )}

          {/* Direct Communication with Victim via WhatsApp or Call */}
          {sel.contactPhone && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">Victim Contact: {sel.contactPhone}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-semibold border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                  asChild
                >
                  <a
                    href={getWhatsAppShareUrl(
                      sel.contactPhone,
                      `Hello from Flood Rescue Control. We have received your SOS #${sel.id} at ${sel.location}. A rescue team is on the way. Please stay above water.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageSquare className="size-3.5 mr-1" /> WhatsApp
                  </a>
                </Button>
                <Button size="sm" variant="outline" className="h-8 text-xs font-semibold" asChild>
                  <a href={`tel:${sel.contactPhone}`}>
                    <Phone className="size-3.5 mr-1 text-primary" /> Call Victim
                  </a>
                </Button>
              </div>
            </div>
          )}

          <dl className="space-y-1.5 text-sm">
            {[["Access route", "Fire Station Central → Hospital Rd → " + sel.location], ["Flood depth on route", `max ${sel.depth} mm`], ["Recommended vehicle", sel.vehicle], ["Nearest hospital", nearest.name], ["Team assignment", sel.team === "—" ? "Unassigned" : `Team ${sel.team} · ${sel.status}`]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b pb-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
          <p className="flex items-center gap-2 rounded bg-risk/15 p-2 text-sm text-risk"><AlertTriangle className="size-4" /> Hidden hazards: open manhole, strong current on approach</p>
          <div className="grid grid-cols-2 gap-2">{[1, 2].map((n) => <div key={n} className="flex aspect-video items-center justify-center rounded bg-muted font-mono text-xs text-muted-foreground"><Video className="mr-1 size-4" /> CCTV {n} · LIVE</div>)}</div>

          {/* Communications Log */}
          <div>
            <div className="mb-1 text-sm font-semibold">Communication log</div>
            <ul className="space-y-1 font-mono text-xs text-muted-foreground">
              {commLogs.map((log, idx) => (
                <li key={idx} className={idx === 0 && log.includes("GPS Camera") ? "text-primary font-semibold" : ""}>
                  {log}
                </li>
              ))}
            </ul>
          </div>

          {/* AI Tactical Directive Card (Powered by Nemotron 3 Ultra) */}
          {aiPlan && (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1.5 text-primary">
                  <Bot className="size-4" /> Nemotron 3 Ultra Tactical Directive
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">Live Dispatch AI</span>
              </div>
              <div className="whitespace-pre-line text-foreground/90 font-mono text-[11px] leading-relaxed bg-background/80 p-2.5 rounded border">
                {aiPlan}
              </div>
            </div>
          )}

          {/* Responder Action Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant="default"
              className="bg-primary/90 hover:bg-primary text-primary-foreground gap-1.5 col-span-2"
              onClick={handleRunAiTriage}
              disabled={aiLoading}
            >
              {aiLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Bot className="size-3.5" />}
              {aiLoading ? "Analyzing Incident with Nemotron 3 Ultra..." : "AI Tactical Plan (Nemotron 3 Ultra)"}
            </Button>
            <Button size="sm" onClick={() => { setCorridor(true); toast.success("Rescue route generated"); }}><RouteIcon /> Generate Route</Button>
            <Button size="sm" variant="outline" onClick={() => upd({ team: "Charlie", status: "Assigned" }, "Team Charlie assigned")}><UserPlus /> Assign Team</Button>
            <Button
              size="sm"
              variant="outline"
              className="border-primary/40 text-primary hover:bg-primary/10"
              onClick={() => setGpsCameraOpen(true)}
            >
              <Camera className="size-3.5 mr-1" /> GPS Camera
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={getGoogleMapsUrl(sel.pos[0], sel.pos[1])} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5 text-primary" /> Google Maps
              </a>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={getGoogleStreetViewUrl(sel.pos[0], sel.pos[1])} target="_blank" rel="noopener noreferrer">
                <Compass className="size-3.5 text-caution" /> Street View
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={() => toast("Location shared")}><Share2 /> Share Location</Button>
            <Button size="sm" variant="outline" onClick={() => toast("Backup requested")}><LifeBuoy /> Request Backup</Button>
            <Button size="sm" variant="outline" onClick={() => toast("Opening CCTV feed")}><Video /> View CCTV</Button>
            <Button size="sm" variant="safe" onClick={() => upd({ status: "Resolved" }, "Marked resolved")}><CheckCircle2 /> Mark Resolved</Button>
          </div>
        </section>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          WATER LEVEL RISE & FALL MONITOR (SAFETY OFFICER ALERT DESK)
      ───────────────────────────────────────────────────────────── */}
      <section className="border-t bg-surface/50 p-4 md:px-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Droplets className="size-5 text-flood" /> Water Level Rise &amp; Lowering Monitor
            </h2>
            <p className="text-xs text-muted-foreground">
              Real-time trend analysis. Broadcast alerts to citizens &amp; safety teams via WhatsApp or SMS when water rises or recedes.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setWaterTrends(getAllWaterTrends());
              toast.success("Water level trend data refreshed");
            }}
          >
            <RefreshCw className="size-3.5 mr-1" /> Refresh Readings
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {waterTrends.slice(0, 6).map((trend) => {
            const isRapid = trend.deltaMm >= 35;
            const isReceding = trend.deltaMm <= -15;

            return (
              <div
                key={trend.roadId}
                className="panel p-3.5 space-y-2.5 transition hover:shadow-md"
                style={{
                  borderLeft: `4px solid ${
                    isRapid ? "var(--danger)" : isReceding ? "var(--safe)" : "var(--caution)"
                  }`,
                }}
              >
                <div className="flex items-start justify-between gap-1">
                  <div>
                    <h3 className="font-bold text-sm leading-tight">{trend.roadName}</h3>
                    <span className="font-mono text-xs text-muted-foreground">
                      Depth: <strong className="text-foreground">{trend.currentDepthMm} mm</strong> (was {trend.previousDepthMm} mm)
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                      trend.trend === "Rising"
                        ? "bg-danger/15 text-danger"
                        : trend.trend === "Falling"
                          ? "bg-safe/15 text-safe"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {trend.trend === "Rising" ? (
                      <TrendingUp className="size-3.5" />
                    ) : trend.trend === "Falling" ? (
                      <TrendingDown className="size-3.5" />
                    ) : null}
                    {trend.trend}
                  </span>
                </div>

                <div className="text-xs font-medium text-muted-foreground">
                  {trend.rateDescription}
                </div>

                <p className="text-xs text-muted-foreground rounded bg-muted/60 p-2 leading-relaxed">
                  <strong>Directive:</strong> {trend.actionRecommendation}
                </p>

                {/* Quick Officer Actions: WhatsApp Broadcast & Rise Simulation */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400 font-semibold"
                    onClick={() => handleBroadcastWhatsApp(trend)}
                    title="Send official warning via WhatsApp"
                  >
                    <MessageSquare className="size-3 mr-1" /> WhatsApp Alert
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] text-danger hover:bg-danger/10"
                    onClick={() => handleSimulateLevel(trend.roadId, 40)}
                    title="Simulate +40 mm water rise"
                  >
                    +40mm Rise
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] text-safe hover:bg-safe/10"
                    onClick={() => handleSimulateLevel(trend.roadId, -35)}
                    title="Simulate -35 mm water drop"
                  >
                    -35mm Recede
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Full Photo Preview Lightbox Dialog */}
      {selectedPhotoModal && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setSelectedPhotoModal(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-xl bg-background p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b">
              <div className="flex items-center gap-2">
                <Camera className="size-4 text-primary" />
                <span className="font-semibold text-sm">
                  Verified Ground Truth · Incident #{sel.id}
                </span>
                <span className="rounded bg-safe/15 px-2 py-0.5 text-xs font-bold text-safe">
                  GPS STAMPED
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  asChild
                >
                  <a href={selectedPhotoModal} download={`Incident-${sel.id}-GPS-Photo.jpg`}>
                    <Download className="size-3.5 mr-1" /> Download Photo
                  </a>
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSelectedPhotoModal(null)}>
                  Close
                </Button>
              </div>
            </div>

            <img
              src={selectedPhotoModal}
              alt="Enlarged incident flood photo"
              className="max-h-[70vh] w-full object-contain rounded-lg bg-black/40"
            />

            <div className="flex justify-between items-center pt-2 text-xs text-muted-foreground font-mono">
              <span>Location: {sel.location} · Pos: [{sel.pos[0].toFixed(4)}, {sel.pos[1].toFixed(4)}]</span>
              <span>{sel.timestamp || "Verified Scene"}</span>
            </div>
          </div>
        </div>
      )}

      {/* GPS Camera Modal for Active Incident */}
      <GpsCameraModal
        open={gpsCameraOpen}
        onOpenChange={setGpsCameraOpen}
        initialLocationName={sel.location}
        defaultPos={sel.pos}
        targetIncidentId={sel.id}
        onPhotoCaptured={handleGpsPhotoCaptured}
      />

      {/* GPS Camera Modal for New Incident */}
      <GpsCameraModal
        open={newIncidentGpsModalOpen}
        onOpenChange={setNewIncidentGpsModalOpen}
        initialLocationName={newLocation}
        defaultPos={newGpsPos}
        onPhotoCaptured={handleNewIncidentGpsPhoto}
      />

      {/* Log New Field Incident Dialog */}
      <Dialog open={newIncidentModalOpen} onOpenChange={setNewIncidentModalOpen}>
        <DialogContent className="max-w-md sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2">
              <PlusCircle className="size-5 text-primary" /> Log Field Incident with GPS Photo
            </DialogTitle>
            <DialogDescription className="text-xs">
              Direct responder dispatch log. Pin verified on-site emergency to live operational map.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold block mb-1">Priority Level</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as any)}
                  className="w-full h-9 rounded-md border bg-background px-2"
                >
                  <option value="P1">P1 - Life Threatening</option>
                  <option value="P2">P2 - Urgent / Trapped</option>
                  <option value="P3">P3 - Caution / Hazard</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Estimated Depth (mm)</label>
                <Input
                  type="number"
                  value={newDepth}
                  onChange={(e) => setNewDepth(Number(e.target.value))}
                  className="h-9"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">Incident Type</label>
              <Input
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
                placeholder="e.g. Stranded family, deep submerged car"
                className="h-9"
              />
            </div>

            <div>
              <label className="font-semibold block mb-1">Location / Street Landmark</label>
              <Input
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="e.g. Marine Drive Underpass Exit"
                className="h-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold block mb-1">People in Danger</label>
                <Input
                  type="number"
                  value={newPeople}
                  onChange={(e) => setNewPeople(Number(e.target.value))}
                  className="h-9"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Required Vehicle</label>
                <select
                  value={newVehicle}
                  onChange={(e) => setNewVehicle(e.target.value)}
                  className="w-full h-9 rounded-md border bg-background px-2"
                >
                  <option value="Heavy Rescue Truck">Heavy Rescue Truck</option>
                  <option value="Ambulance">Ambulance</option>
                  <option value="Fire Truck">Fire Truck</option>
                  <option value="Inflatable Boat">Inflatable Boat</option>
                </select>
              </div>
            </div>

            {/* GPS Photo Capture for new incident */}
            <div className="rounded-lg border bg-surface/50 p-2.5 space-y-2">
              <label className="font-semibold block">Live GPS Photo Evidence</label>
              {newGpsPhoto ? (
                <div className="relative overflow-hidden rounded-md border">
                  <img src={newGpsPhoto} alt="Captured evidence" className="h-28 w-full object-cover" />
                  <div className="p-1.5 flex justify-between items-center bg-black/60 text-white font-mono text-[10px]">
                    <span>GPS Attached</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-5 text-red-300 hover:text-red-100 p-0"
                      onClick={() => setNewGpsPhoto("")}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full h-11 border-primary/40 bg-primary/5 hover:bg-primary/10 font-semibold"
                  onClick={() => setNewIncidentGpsModalOpen(true)}
                >
                  <Camera className="size-4 mr-1.5 text-primary" /> Take Live GPS Photo
                </Button>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setNewIncidentModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSubmitNewIncident}>
              <PlusCircle className="size-3.5 mr-1" /> Log Field Incident
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
