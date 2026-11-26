import {
  ROADS as SEED_ROADS,
  INCIDENTS as SEED_INCIDENTS,
  HAZARDS as SEED_HAZARDS,
  ALERTS as SEED_ALERTS,
  POIS as SEED_POIS,
  type Road,
  type Incident,
  type Hazard,
  type Alert,
  type Poi,
  type LatLng,
} from "./data";

export interface CitizenReport {
  id: string;
  type: string;
  waterDepth: string;
  depthMm: number;
  location: string;
  pos: LatLng;
  description?: string;
  photoUrl?: string;
  phone?: string;
  status: "Pending Verification" | "Verified" | "Action Taken" | "Resolved";
  createdAt: string;
}

const STORAGE_KEYS = {
  ROADS: "aquaroute_db_roads",
  INCIDENTS: "aquaroute_db_incidents",
  HAZARDS: "aquaroute_db_hazards",
  REPORTS: "aquaroute_db_reports",
  ALERTS: "aquaroute_db_alerts",
};

// In-memory cache
let roadsCache: Road[] = [...SEED_ROADS];
let incidentsCache: Incident[] = [...SEED_INCIDENTS];
let hazardsCache: Hazard[] = [...SEED_HAZARDS];
let alertsCache: Alert[] = [...SEED_ALERTS];
let poisCache: Poi[] = [...SEED_POIS];
let reportsCache: CitizenReport[] = [
  {
    id: "RPT-821941",
    type: "Deep Water",
    waterDepth: "Knee Depth",
    depthMm: 380,
    location: "Riverside Road near City Bank",
    pos: [19.022, 72.848],
    description: "Water reaching above car tires. Two vehicles turned back.",
    status: "Verified",
    createdAt: "8 mins ago",
  },
  {
    id: "RPT-821890",
    type: "Open Manhole",
    waterDepth: "Waist Depth",
    depthMm: 450,
    location: "Old Mill Street junction",
    pos: [19.015, 72.828],
    description: "Drain cover dislodged by strong water pressure. Danger to pedestrians.",
    status: "Action Taken",
    createdAt: "15 mins ago",
  },
  {
    id: "RPT-821812",
    type: "Trapped Vehicle",
    waterDepth: "More Than Waist Depth",
    depthMm: 620,
    location: "Marine Drive Underpass entry",
    pos: [18.949, 72.823],
    description: "Family stuck in car with rising water.",
    status: "Verified",
    createdAt: "22 mins ago",
  },
];

function isBrowserStorage(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined" &&
    typeof window.localStorage.getItem === "function"
  );
}

// Load from localStorage on client
if (isBrowserStorage()) {
  try {
    const storedRoads = window.localStorage.getItem(STORAGE_KEYS.ROADS);
    if (storedRoads) roadsCache = JSON.parse(storedRoads);

    const storedIncidents = window.localStorage.getItem(STORAGE_KEYS.INCIDENTS);
    if (storedIncidents) incidentsCache = JSON.parse(storedIncidents);

    const storedHazards = window.localStorage.getItem(STORAGE_KEYS.HAZARDS);
    if (storedHazards) hazardsCache = JSON.parse(storedHazards);

    const storedReports = window.localStorage.getItem(STORAGE_KEYS.REPORTS);
    if (storedReports) reportsCache = JSON.parse(storedReports);

    const storedAlerts = window.localStorage.getItem(STORAGE_KEYS.ALERTS);
    if (storedAlerts) alertsCache = JSON.parse(storedAlerts);
  } catch (err) {
    console.warn("Storage sync failed, using default database seeds", err);
  }
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function subscribeDatabase(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function persist(key: string, data: any) {
  if (isBrowserStorage()) {
    try {
      window.localStorage.setItem(key, JSON.stringify(data));
    } catch {}
  }
}

// ----------------- ROADS -----------------
export function getDbRoads(): Road[] {
  return roadsCache;
}

export function updateDbRoad(id: string, patch: Partial<Road>) {
  roadsCache = roadsCache.map((r) => (r.id === id ? { ...r, ...patch } : r));
  persist(STORAGE_KEYS.ROADS, roadsCache);
  notify();
  return roadsCache.find((r) => r.id === id);
}

export function toggleRoadClosure(id: string, isClosed: boolean) {
  const road = roadsCache.find((r) => r.id === id);
  if (!road) return;
  const newDepth = isClosed ? Math.max(550, road.depth) : Math.min(80, road.depth);
  updateDbRoad(id, {
    depth: newDepth,
    verified: "Just now",
  });
}

// ----------------- CITIZEN REPORTS -----------------
export function getDbReports(): CitizenReport[] {
  return reportsCache;
}

export function addDbReport(report: Omit<CitizenReport, "id" | "createdAt" | "status"> & { id?: string }): CitizenReport {
  const newReport: CitizenReport = {
    ...report,
    id: report.id || `RPT-${Date.now().toString().slice(-6)}`,
    status: "Pending Verification",
    createdAt: "Just now",
  };
  reportsCache = [newReport, ...reportsCache];
  persist(STORAGE_KEYS.REPORTS, reportsCache);

  // Also dynamically create a POI marker on the map!
  poisCache = [
    ...poisCache,
    {
      id: newReport.id,
      kind: "report",
      name: `Citizen Report: ${newReport.type} (${newReport.waterDepth})`,
      pos: newReport.pos,
      info: newReport.location,
    },
  ];

  notify();
  return newReport;
}

export function updateDbReportStatus(id: string, status: CitizenReport["status"]) {
  reportsCache = reportsCache.map((r) => (r.id === id ? { ...r, status } : r));
  persist(STORAGE_KEYS.REPORTS, reportsCache);
  notify();
}

// ----------------- INCIDENTS -----------------
export function getDbIncidents(): Incident[] {
  return incidentsCache;
}

export function addDbIncident(incident: Incident): Incident {
  incidentsCache = [incident, ...incidentsCache];
  persist(STORAGE_KEYS.INCIDENTS, incidentsCache);

  // Add marker to map POIs
  poisCache = [
    ...poisCache,
    {
      id: incident.id,
      kind: "incident",
      name: `🚨 ${incident.type} (${incident.location})`,
      pos: incident.pos,
      info: `${incident.people} people · ${incident.depth} mm water · ${incident.waterTrend || "Rising"}`,
    },
  ];

  notify();
  return incident;
}

export function updateDbIncident(id: string, patch: Partial<Incident>) {
  incidentsCache = incidentsCache.map((inc) => (inc.id === id ? { ...inc, ...patch } : inc));
  persist(STORAGE_KEYS.INCIDENTS, incidentsCache);
  notify();
  return incidentsCache.find((i) => i.id === id);
}

// ----------------- HAZARDS -----------------
export function getDbHazards(): Hazard[] {
  return hazardsCache;
}

export function addDbHazard(hazard: Hazard) {
  hazardsCache = [hazard, ...hazardsCache];
  persist(STORAGE_KEYS.HAZARDS, hazardsCache);
  notify();
}

// ----------------- ALERTS -----------------
export function getDbAlerts(): Alert[] {
  return alertsCache;
}

export function addDbAlert(alert: Alert): Alert {
  alertsCache = [alert, ...alertsCache];
  persist(STORAGE_KEYS.ALERTS, alertsCache);
  notify();
  return alert;
}

export function getDbPois(): Poi[] {
  return poisCache;
}

// ----------------- RESET DATABASE -----------------
export function resetDatabaseToDefaults() {
  roadsCache = [...SEED_ROADS];
  incidentsCache = [...SEED_INCIDENTS];
  hazardsCache = [...SEED_HAZARDS];
  alertsCache = [...SEED_ALERTS];
  if (isBrowserStorage()) {
    Object.values(STORAGE_KEYS).forEach((k) => window.localStorage.removeItem(k));
  }
  notify();
}

// ----------------- LIVE REALTIME MUNICIPAL SENSOR SIMULATION -----------------
// Continuously updates water depth sensor telemetry in real time across all app pages
if (typeof window !== "undefined") {
  setInterval(() => {
    if (roadsCache && roadsCache.length > 0) {
      const count = Math.random() > 0.5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * roadsCache.length);
        const road = roadsCache[idx];
        if (road && !road.closed) {
          const delta = (Math.random() > 0.45 ? 1 : -1) * (Math.floor(Math.random() * 10) + 4);
          const newDepth = Math.max(10, Math.min(850, road.depth + delta));
          roadsCache[idx] = { ...road, depth: newDepth };
        }
      }
      notify();
    }
  }, 25000); // 25s continuous real-time refresh
}
