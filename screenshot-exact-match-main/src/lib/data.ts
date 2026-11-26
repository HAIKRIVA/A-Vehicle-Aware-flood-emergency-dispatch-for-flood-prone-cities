// Mock data for the sample city "Bayview" (coordinates around Mumbai coast).
export type Status = "safe" | "caution" | "risk" | "danger";
export type LatLng = [number, number];

export const CITY = { name: "Bayview City", center: [19.03, 72.85] as LatLng };

export const STATUS_LABEL: Record<Status, string> = {
  safe: "Passable",
  caution: "Caution",
  risk: "High Risk",
  danger: "Impassable",
};

export const STATUS_VAR: Record<Status, string> = {
  safe: "var(--safe)",
  caution: "var(--caution)",
  risk: "var(--risk)",
  danger: "var(--danger)",
};

export function statusFromDepth(mm: number): Status {
  if (mm < 100) return "safe";
  if (mm < 250) return "caution";
  if (mm < 450) return "risk";
  return "danger";
}

export const VEHICLES = [
  { id: "pedestrian", label: "Pedestrian", threshold: 150 },
  { id: "bicycle", label: "Bicycle", threshold: 150 },
  { id: "motorcycle", label: "Motorcycle", threshold: 200 },
  { id: "car", label: "Car", threshold: 300 },
  { id: "suv", label: "SUV", threshold: 350 },
  { id: "van", label: "Delivery Van", threshold: 350 },
  { id: "bus", label: "Bus", threshold: 450 },
  { id: "ambulance", label: "Ambulance", threshold: 400 },
  { id: "firetruck", label: "Fire Truck", threshold: 500 },
  { id: "rescue", label: "Heavy Rescue Truck", threshold: 500 },
] as const;
export type VehicleId = (typeof VEHICLES)[number]["id"];
export const vehicleById = (id: string) => VEHICLES.find((v) => v.id === id) ?? VEHICLES[3];

export const HAZARD_WARNINGS = ["Submerged obstacle", "Open manhole", "Sudden drop", "Deep trench", "Strong current"];

export interface Road {
  id: string;
  name: string;
  zone: string;
  depth: number;
  path: LatLng[];
  hazards: string[];
  source: string;
  verified: string;
  confidence: "Verified" | "Likely" | "Possible";
}

const roadSeed: [string, string, number, LatLng, LatLng, string[], string][] = [
  ["Marine Drive Underpass", "South", 620, [18.943, 72.823], [18.952, 72.824], ["Strong current", "Sudden drop"], "CCTV"],
  ["Riverside Road", "Central", 380, [19.02, 72.845], [19.031, 72.853], ["Submerged obstacle"], "Drone Footage"],
  ["Central Market Lane", "Central", 60, [19.0, 72.835], [19.006, 72.84], [], "Citizen Report"],
  ["East Bridge Approach", "East", 520, [19.05, 72.88], [19.056, 72.89], ["Deep trench", "Strong current"], "Satellite Radar"],
  ["Harbour Link Road", "East", 290, [18.96, 72.84], [18.972, 72.848], ["Open manhole"], "City Sensor"],
  ["Station Road", "North", 180, [19.07, 72.84], [19.078, 72.846], [], "CCTV"],
  ["Lakeview Avenue", "West", 120, [19.08, 72.83], [19.086, 72.836], [], "Citizen Report"],
  ["Old Mill Street", "Central", 450, [19.012, 72.83], [19.018, 72.826], ["Submerged obstacle", "Open manhole"], "Drone Footage"],
  ["Sion Circle", "North", 340, [19.04, 72.862], [19.045, 72.868], ["Sudden drop"], "Elevation Model"],
  ["Ring Road Sector 4", "East", 90, [19.06, 72.9], [19.066, 72.91], [], "Satellite Radar"],
  ["Hospital Road", "Central", 40, [19.025, 72.858], [19.028, 72.866], [], "CCTV"],
  ["Creek Bypass", "East", 710, [19.035, 72.895], [19.044, 72.9], ["Strong current", "Deep trench"], "Drone Footage"],
  ["Gandhi Nagar Main", "West", 230, [19.055, 72.828], [19.06, 72.834], [], "Citizen Report"],
  ["Dock Yard Road", "South", 400, [18.965, 72.835], [18.97, 72.838], ["Open manhole"], "City Sensor"],
  ["University Road", "North", 70, [19.09, 72.86], [19.094, 72.868], [], "CCTV"],
  ["Western Express Lane", "West", 260, [19.1, 72.85], [19.11, 72.852], [], "Satellite Radar"],
  ["Koliwada Lane", "Central", 500, [19.03, 72.835], [19.034, 72.84], ["Sudden drop", "Submerged obstacle"], "Drone Footage"],
  ["Temple Street", "South", 150, [18.98, 72.83], [18.985, 72.832], [], "Citizen Report"],
  ["Airport Feeder", "North", 30, [19.095, 72.88], [19.1, 72.89], [], "City Sensor"],
  ["Salt Pan Road", "East", 560, [19.02, 72.89], [19.026, 72.9], ["Deep trench"], "Elevation Model"],
  ["Fort Junction", "South", 210, [18.935, 72.835], [18.94, 72.84], [], "CCTV"],
  ["Mahim Causeway", "West", 330, [19.04, 72.84], [19.047, 72.842], ["Strong current"], "Satellite Radar"],
];

export const ROADS: Road[] = roadSeed.map(([name, zone, depth, a, b, hazards, source], i) => ({
  id: `R${101 + i}`,
  name,
  zone,
  depth,
  path: [a, [(a[0] + b[0]) / 2 + 0.002, (a[1] + b[1]) / 2 - 0.002], b],
  hazards,
  source,
  verified: `${(i % 9) + 1} min ago`,
  confidence: (["Verified", "Likely", "Possible"] as const)[i % 3],
}));

export type PoiKind = "cctv" | "shelter" | "hospital" | "fire" | "team" | "report" | "drone" | "incident";
export interface Poi { id: string; kind: PoiKind; name: string; pos: LatLng; info?: string }

export const POIS: Poi[] = [
  ...[
    [18.948, 72.822], [19.024, 72.848], [19.052, 72.884], [18.966, 72.843], [19.073, 72.843], [19.042, 72.865], [19.015, 72.829], [19.098, 72.885],
  ].map((p, i) => ({ id: `C${i + 1}`, kind: "cctv" as const, name: `CCTV Cam ${i + 1}`, pos: p as LatLng, info: i === 4 ? "Offline" : "Live" })),
  ...[
    ["Bayview Municipal School", 19.06, 72.855], ["St. Xavier Community Hall", 19.008, 72.845], ["North Sports Complex", 19.09, 72.85], ["Harbour Relief Camp", 18.975, 72.85], ["East Ward Shelter", 19.065, 72.895],
  ].map(([n, a, b], i) => ({ id: `S${i + 1}`, kind: "shelter" as const, name: n as string, pos: [a, b] as LatLng, info: `${120 + i * 40} beds free` })),
  ...[
    ["City General Hospital", 19.027, 72.862], ["Bayview Children's Hospital", 19.075, 72.835], ["Harbour Trauma Centre", 18.958, 72.83], ["East Medical College", 19.048, 72.905], ["Northgate Hospital", 19.105, 72.865],
  ].map(([n, a, b], i) => ({ id: `H${i + 1}`, kind: "hospital" as const, name: n as string, pos: [a, b] as LatLng, info: `ER wait ${10 + i * 5} min` })),
  { id: "F1", kind: "fire", name: "Fire Station Central", pos: [19.01, 72.85] },
  { id: "F2", kind: "fire", name: "Fire Station East", pos: [19.055, 72.875] },
  ...["Alpha", "Bravo", "Charlie", "Delta"].map((t, i) => ({
    id: `T${i + 1}`, kind: "team" as const, name: `Rescue Team ${t}`, pos: [[19.02, 72.87], [18.955, 72.83], [19.065, 72.85], [19.04, 72.895]][i] as LatLng, info: ["En Route", "On Site", "Available", "Assigned"][i],
  })),
  { id: "P1", kind: "report", name: "Citizen report: knee-deep water", pos: [19.033, 72.838] },
  { id: "P2", kind: "report", name: "Citizen report: car stalled", pos: [18.982, 72.832] },
];

export interface Hazard {
  id: string; type: string; location: string; pos: LatLng; confidence: "Verified" | "Likely" | "Possible";
  source: string; depth: number; action: string; updated: string;
}
export const HAZARD_TYPES = ["Submerged Vehicle", "Open Manhole", "Broken Road Surface", "Deep Trench", "Sudden Elevation Drop", "Debris or Fallen Tree", "Damaged Drainage Cover", "Strong Water Current", "Electrical Hazard"];
export const HAZARDS: Hazard[] = [
  ["Open Manhole", "Harbour Link Road, near Gate 3", [18.966, 72.844], "Verified", "Drone Footage", 290],
  ["Submerged Vehicle", "Riverside Road km 2.1", [19.026, 72.849], "Verified", "CCTV", 380],
  ["Deep Trench", "Creek Bypass construction zone", [19.04, 72.897], "Likely", "Elevation Model", 710],
  ["Sudden Elevation Drop", "Marine Drive Underpass entry", [18.946, 72.823], "Verified", "Elevation Model", 620],
  ["Debris or Fallen Tree", "Temple Street", [18.983, 72.831], "Possible", "Citizen Report", 150],
  ["Strong Water Current", "East Bridge Approach", [19.053, 72.885], "Verified", "Drone Footage", 520],
  ["Electrical Hazard", "Koliwada Lane transformer", [19.032, 72.837], "Likely", "City Sensor", 500],
  ["Damaged Drainage Cover", "Dock Yard Road", [18.968, 72.836], "Likely", "City Sensor", 400],
  ["Broken Road Surface", "Sion Circle south arm", [19.043, 72.865], "Possible", "Citizen Report", 340],
  ["Open Manhole", "Old Mill Street", [19.015, 72.828], "Verified", "Drone Footage", 450],
  ["Submerged Vehicle", "Salt Pan Road", [19.023, 72.895], "Likely", "CCTV", 560],
].map(([type, location, pos, confidence, source, depth], i) => ({
  id: `HZ${i + 1}`, type: type as string, location: location as string, pos: pos as LatLng,
  confidence: confidence as Hazard["confidence"], source: source as string, depth: depth as number,
  action: (depth as number) > 300 ? "Do not enter. Use alternative route." : "Proceed slowly, stay on road centre.",
  updated: `${(i % 7) + 2} min ago`,
}));

export type Severity = "Critical" | "Warning" | "Watch" | "Resolved";
export const SEVERITY_VAR: Record<Severity, string> = { Critical: "var(--danger)", Warning: "var(--risk)", Watch: "var(--caution)", Resolved: "var(--safe)" };
export interface Alert {
  id: string; severity: Severity; title: string; location: string; pos: LatLng; description: string;
  trend: "Rising" | "Stable" | "Falling"; duration: string; roads: number; action: string; updated: string;
}
export const ALERTS: Alert[] = [
  { id: "A1", severity: "Critical", title: "Red alert: Water level rising on Marine Drive underpass.", location: "Marine Drive, South Zone", pos: [18.947, 72.823], description: "Depth 620 mm and rising ~40 mm every 10 minutes. Underpass closed.", trend: "Rising", duration: "4–6 hours", roads: 5, action: "Avoid area. Use Fort Junction detour.", updated: "1 min ago" },
  { id: "A2", severity: "Critical", title: "Severe alert: Rescue route affected near East Bridge.", location: "East Bridge, East Zone", pos: [19.053, 72.885], description: "Strong current across approach road. Heavy vehicles only with escort.", trend: "Rising", duration: "3 hours", roads: 3, action: "Responders reroute via Ring Road Sector 4.", updated: "3 min ago" },
  { id: "A3", severity: "Warning", title: "Caution: Possible submerged debris near Riverside Road.", location: "Riverside Road, Central", pos: [19.026, 72.849], description: "Drone footage shows submerged vehicle and debris under 380 mm water.", trend: "Stable", duration: "2 hours", roads: 2, action: "Cars avoid. Pedestrians do not walk through.", updated: "5 min ago" },
  { id: "A4", severity: "Warning", title: "Waterlogging at Old Mill Street junction.", location: "Old Mill Street, Central", pos: [19.015, 72.828], description: "Open manhole reported. 450 mm depth.", trend: "Rising", duration: "2–3 hours", roads: 2, action: "Avoid junction.", updated: "8 min ago" },
  { id: "A5", severity: "Watch", title: "Heavy rain expected over North Zone in next hour.", location: "North Zone", pos: [19.08, 72.85], description: "Forecast 45 mm/h rainfall. Low-lying lanes may flood.", trend: "Stable", duration: "1–2 hours", roads: 6, action: "Plan travel early. Monitor alerts.", updated: "10 min ago" },
  { id: "A6", severity: "Resolved", title: "Road reopened: Floodwater receding near Central Market.", location: "Central Market Lane", pos: [19.003, 72.837], description: "Depth now 60 mm. Road open to all vehicles.", trend: "Falling", duration: "—", roads: 1, action: "Drive with caution.", updated: "12 min ago" },
];

export type IncidentStatus = "New" | "Assigned" | "En Route" | "On Site" | "Resolved";
export interface Incident {
  id: string;
  priority: "P1" | "P2" | "P3";
  type: string;
  location: string;
  pos: LatLng;
  people: number;
  vehicle: string;
  team: string;
  status: IncidentStatus;
  depth: number;
  photoUrl?: string;
  timestamp?: string;
  waterTrend?: "Rising" | "Falling" | "Stable";
  rateOfChange?: string;
  contactPhone?: string;
  reportedBy?: string;
  notes?: string;
  isSosAlert?: boolean;
}
export const INCIDENTS: Incident[] = [
  { id: "INC-2041", priority: "P1", type: "Trapped vehicle with family", location: "Marine Drive Underpass", pos: [18.949, 72.823], people: 4, vehicle: "Heavy Rescue Truck", team: "—", status: "New", depth: 620 },
  { id: "INC-2038", priority: "P1", type: "Elderly residents stranded", location: "Koliwada Lane", pos: [19.032, 72.838], people: 7, vehicle: "Heavy Rescue Truck", team: "Alpha", status: "En Route", depth: 500 },
  { id: "INC-2035", priority: "P2", type: "Medical emergency", location: "Sion Circle", pos: [19.042, 72.864], people: 1, vehicle: "Ambulance", team: "Bravo", status: "On Site", depth: 340 },
  { id: "INC-2033", priority: "P2", type: "Electrical hazard", location: "Koliwada transformer", pos: [19.031, 72.836], people: 0, vehicle: "Fire Truck", team: "Delta", status: "Assigned", depth: 500 },
  { id: "INC-2029", priority: "P3", type: "Fallen tree blocking road", location: "Temple Street", pos: [18.983, 72.831], people: 0, vehicle: "Fire Truck", team: "Charlie", status: "Resolved", depth: 150 },
  { id: "INC-2027", priority: "P2", type: "Bus stalled with passengers", location: "Salt Pan Road", pos: [19.023, 72.894], people: 22, vehicle: "Heavy Rescue Truck", team: "—", status: "New", depth: 560 },
];

export const LAST_UPDATED = "2 minutes ago";

export function computeRoutes(vehicleId: string, seed = 0) {
  const th = vehicleById(vehicleId).threshold;
  const base = [
    { name: "Safest Route", time: 34, dist: 14.2, depth: 110, caution: 1, avoided: 6 },
    { name: "Fastest Safe Route", time: 24, dist: 11.8, depth: 240, caution: 3, avoided: 4 },
    { name: "Shortest Route with Warnings", time: 19, dist: 9.4, depth: 420, caution: 5, avoided: 1 },
  ];
  return base.map((r, i) => {
    const depth = r.depth + seed * 25;
    const safe = depth <= th;
    const score = Math.max(5, Math.round(100 - (depth / th) * 55 - r.caution * 4));
    return { ...r, id: i, depth, safe, score: safe ? score : Math.min(score, 30), status: safe ? (depth > th * 0.7 ? "Caution" : "Safe") : "Not safe" };
  });
}

export interface EmergencyCorridor {
  id: string;
  name: string;
  color: string;
  type: "evacuation" | "hospital_arterial" | "relief_convoy";
  description: string;
  path: LatLng[];
}

export const EMERGENCY_CORRIDORS: EmergencyCorridor[] = [
  {
    id: "EM-1",
    name: "Coastal High-Ground Evacuation Spine",
    color: "#10b981",
    type: "evacuation",
    description: "Primary high-elevation evacuation corridor connecting South Coast to Bayview Municipal School Shelter.",
    path: [
      [18.943, 72.825],
      [18.97, 72.835],
      [19.005, 72.842],
      [19.035, 72.85],
      [19.06, 72.855],
    ],
  },
  {
    id: "EM-2",
    name: "Central Trauma Hospital Arterial",
    color: "#3b82f6",
    type: "hospital_arterial",
    description: "Dedicated priority emergency medical arterial connecting City General Hospital to Bayview Children's Hospital.",
    path: [
      [19.027, 72.862],
      [19.045, 72.855],
      [19.065, 72.845],
      [19.075, 72.835],
    ],
  },
  {
    id: "EM-3",
    name: "East Sector Flood Relief Bypass",
    color: "#8b5cf6",
    type: "relief_convoy",
    description: "Heavy rescue equipment and supply route avoiding submerged bridge underpasses to East Ward Shelter.",
    path: [
      [19.01, 72.85],
      [19.04, 72.87],
      [19.055, 72.885],
      [19.065, 72.895],
    ],
  },
  {
    id: "EM-4",
    name: "Northgate Storm Evacuation Link",
    color: "#06b6d4",
    type: "evacuation",
    description: "Elevated arterial linking North Sports Complex to Northgate Hospital Trauma Zone.",
    path: [
      [19.085, 72.84],
      [19.09, 72.85],
      [19.1, 72.86],
      [19.105, 72.865],
    ],
  },
];

