/**
 * AquaRoute Risk Engine
 * ─────────────────────────────────────────────────────────────
 * Predicts real-time flood and landslide risk scores using:
 *  • Live weather data (precipitation, rain rate)
 *  • Road water depth observations
 *  • Topological / elevation layers (slope, DEM)
 *  • Time-of-day and historical patterns
 *
 * Outputs a RiskScore (0–100) and a RiskLevel for each segment.
 */

import type { LatLng, Road } from "./data";
import type { WeatherData } from "./api-services";

// ─── Types ───────────────────────────────────────────────────

export type RiskLevel = "Minimal" | "Low" | "Moderate" | "High" | "Severe" | "Extreme";

export interface TopologicalPoint {
  pos: LatLng;
  elevationM: number; // metres above sea level
  slopeDeg: number;   // terrain slope in degrees (0 = flat, 45 = steep)
  soilSaturation: number; // 0–1, estimated soil moisture
  landslideZone: boolean; // in a mapped landslide-prone zone
  drainageClass: "Good" | "Moderate" | "Poor"; // drainage capacity
}

export interface RoadRiskResult {
  roadId: string;
  roadName: string;
  floodRiskScore: number;   // 0–100
  landslideRiskScore: number; // 0–100
  compositeRisk: number;    // 0–100 (weighted combination)
  riskLevel: RiskLevel;
  floodFactors: string[];
  landslideFactors: string[];
  recommendation: string;
  unsafeForVehicles: string[];
  waterDepthMm: number;
  predictedRise: number; // predicted mm rise in next 30 min
}

export interface RouteRiskSummary {
  routeName: string;
  overallRisk: number;      // 0–100
  riskLevel: RiskLevel;
  maxFloodRisk: number;
  maxLandslideRisk: number;
  criticalSegments: number;
  safeAlternativeExists: boolean;
  recommendation: string;
  landslideAlert: boolean;
  flashFloodAlert: boolean;
}

// ─── Topological Layer Data ───────────────────────────────────
// Simulated DEM / topology nodes for Bayview City (Mumbai-region)

export const TOPO_POINTS: TopologicalPoint[] = [
  // South Zone – coastal, near sea level
  { pos: [18.943, 72.823], elevationM: 1.5, slopeDeg: 2, soilSaturation: 0.88, landslideZone: false, drainageClass: "Poor" },
  { pos: [18.96, 72.838], elevationM: 3.2, slopeDeg: 3, soilSaturation: 0.80, landslideZone: false, drainageClass: "Poor" },
  { pos: [18.972, 72.848], elevationM: 4.0, slopeDeg: 4, soilSaturation: 0.75, landslideZone: false, drainageClass: "Moderate" },

  // Central Zone – mid-elevation, mixed drainage
  { pos: [19.003, 72.837], elevationM: 9.5, slopeDeg: 6, soilSaturation: 0.65, landslideZone: false, drainageClass: "Moderate" },
  { pos: [19.012, 72.826], elevationM: 7.0, slopeDeg: 8, soilSaturation: 0.72, landslideZone: false, drainageClass: "Poor" },
  { pos: [19.025, 72.858], elevationM: 12.0, slopeDeg: 5, soilSaturation: 0.60, landslideZone: false, drainageClass: "Good" },
  { pos: [19.03, 72.835], elevationM: 6.0, slopeDeg: 9, soilSaturation: 0.78, landslideZone: true, drainageClass: "Poor" },

  // East Zone – creek-adjacent, flood-prone and hilly
  { pos: [19.035, 72.895], elevationM: 2.5, slopeDeg: 12, soilSaturation: 0.92, landslideZone: true, drainageClass: "Poor" },
  { pos: [19.05, 72.88], elevationM: 8.0, slopeDeg: 18, soilSaturation: 0.85, landslideZone: true, drainageClass: "Poor" },
  { pos: [19.06, 72.9], elevationM: 14.0, slopeDeg: 7, soilSaturation: 0.55, landslideZone: false, drainageClass: "Moderate" },
  { pos: [19.02, 72.89], elevationM: 3.0, slopeDeg: 10, soilSaturation: 0.90, landslideZone: true, drainageClass: "Poor" },

  // North Zone – higher elevation, better drainage
  { pos: [19.07, 72.84], elevationM: 22.0, slopeDeg: 4, soilSaturation: 0.45, landslideZone: false, drainageClass: "Good" },
  { pos: [19.09, 72.86], elevationM: 28.0, slopeDeg: 5, soilSaturation: 0.40, landslideZone: false, drainageClass: "Good" },
  { pos: [19.1, 72.85], elevationM: 31.0, slopeDeg: 3, soilSaturation: 0.38, landslideZone: false, drainageClass: "Good" },
  { pos: [19.04, 72.862], elevationM: 15.0, slopeDeg: 11, soilSaturation: 0.68, landslideZone: false, drainageClass: "Moderate" },

  // West Zone
  { pos: [19.055, 72.828], elevationM: 18.0, slopeDeg: 6, soilSaturation: 0.52, landslideZone: false, drainageClass: "Good" },
  { pos: [19.08, 72.83], elevationM: 20.0, slopeDeg: 5, soilSaturation: 0.48, landslideZone: false, drainageClass: "Good" },
  { pos: [19.04, 72.84], elevationM: 10.0, slopeDeg: 7, soilSaturation: 0.62, landslideZone: false, drainageClass: "Moderate" },

  // Landslide hotspots (hill cuttings near Eastern creek zone)
  { pos: [19.042, 72.898], elevationM: 35.0, slopeDeg: 32, soilSaturation: 0.95, landslideZone: true, drainageClass: "Poor" },
  { pos: [19.058, 72.892], elevationM: 28.0, slopeDeg: 28, soilSaturation: 0.88, landslideZone: true, drainageClass: "Poor" },
  { pos: [19.044, 72.87], elevationM: 24.0, slopeDeg: 22, soilSaturation: 0.82, landslideZone: true, drainageClass: "Poor" },
];

// ─── Helper: find nearest topo point for a LatLng ────────────

export function findNearestTopo(pos: LatLng): TopologicalPoint | undefined {
  if (!TOPO_POINTS.length) return undefined;
  let nearest = TOPO_POINTS[0];
  let minDist = Infinity;
  for (const tp of TOPO_POINTS) {
    const d = Math.hypot(tp.pos[0] - pos[0], tp.pos[1] - pos[1]);
    if (d < minDist) { minDist = d; nearest = tp; }
  }
  return nearest;
}

// ─── Risk Level from Score ────────────────────────────────────

export function riskLevelFromScore(score: number): RiskLevel {
  if (score < 10) return "Minimal";
  if (score < 25) return "Low";
  if (score < 45) return "Moderate";
  if (score < 65) return "High";
  if (score < 82) return "Severe";
  return "Extreme";
}

export const RISK_LEVEL_COLOR: Record<RiskLevel, string> = {
  Minimal: "#10b981",
  Low: "#22c55e",
  Moderate: "#eab308",
  High: "#f97316",
  Severe: "#ef4444",
  Extreme: "#dc2626",
};

// ─── Core: compute flood risk for a road segment ─────────────

export function computeFloodRisk(
  road: Road,
  weather: WeatherData | null,
  topo: TopologicalPoint | undefined,
): { score: number; factors: string[]; predictedRise: number } {
  const factors: string[] = [];
  let score = 0;

  // 1. Current water depth (40 pts max)
  const depthNorm = Math.min(road.depth / 700, 1);
  score += depthNorm * 40;
  if (road.depth >= 450) factors.push("Critical water depth (>450 mm)");
  else if (road.depth >= 250) factors.push("Elevated water depth (>250 mm)");
  else if (road.depth >= 100) factors.push("Moderate water depth (>100 mm)");

  // 2. Precipitation rate (20 pts max)
  if (weather) {
    const precipNorm = Math.min(weather.precipitation / 50, 1);
    score += precipNorm * 20;
    if (weather.precipitation > 35) factors.push("Extreme rainfall rate (>35 mm/h)");
    else if (weather.precipitation > 15) factors.push("Heavy rainfall (>15 mm/h)");
    else if (weather.precipitation > 5) factors.push("Moderate rainfall (>5 mm/h)");
  }

  // 3. Drainage capacity (15 pts max)
  if (topo) {
    if (topo.drainageClass === "Poor") { score += 15; factors.push("Poor drainage infrastructure"); }
    else if (topo.drainageClass === "Moderate") { score += 7; factors.push("Moderate drainage"); }
  }

  // 4. Elevation (10 pts max) — low elevation = more flood risk
  if (topo) {
    const elevRisk = Math.max(0, (20 - topo.elevationM) / 20);
    score += elevRisk * 10;
    if (topo.elevationM < 5) factors.push("Very low elevation (flood basin)");
    else if (topo.elevationM < 10) factors.push("Low-lying area (flood prone)");
  }

  // 5. Hazards on segment (10 pts max)
  const hazardPts = Math.min(road.hazards.length * 4, 10);
  score += hazardPts;
  if (road.hazards.length > 0) factors.push(`${road.hazards.length} active hazard(s): ${road.hazards.slice(0, 2).join(", ")}`);

  // 6. Data source confidence bonus (5 pts max)
  if (road.confidence === "Possible") { score += 5; factors.push("Unverified depth data"); }

  // Predicted rise estimate (mm in next 30 min)
  const precipRate = weather?.precipitation ?? 0;
  const drainageFactor = topo?.drainageClass === "Poor" ? 1.4 : topo?.drainageClass === "Moderate" ? 0.9 : 0.5;
  const predictedRise = Math.round(precipRate * 0.8 * drainageFactor);

  return { score: Math.min(score, 100), factors, predictedRise };
}

// ─── Core: compute landslide risk for a segment ──────────────

export function computeLandslideRisk(
  pos: LatLng,
  weather: WeatherData | null,
  topo: TopologicalPoint | undefined,
): { score: number; factors: string[] } {
  const factors: string[] = [];
  let score = 0;

  if (!topo) return { score: 5, factors: ["Topological data unavailable"] };

  // 1. Slope angle (35 pts max)
  const slopeNorm = Math.min(topo.slopeDeg / 45, 1);
  score += slopeNorm * 35;
  if (topo.slopeDeg > 25) factors.push("Very steep terrain (>25° slope)");
  else if (topo.slopeDeg > 15) factors.push("Steep terrain (>15° slope)");
  else if (topo.slopeDeg > 8) factors.push("Moderate gradient (>8° slope)");

  // 2. Soil saturation (25 pts max)
  score += topo.soilSaturation * 25;
  if (topo.soilSaturation > 0.85) factors.push("Soil at saturation point (>85%)");
  else if (topo.soilSaturation > 0.70) factors.push("Highly saturated soil (>70%)");

  // 3. Mapped landslide zone (20 pts)
  if (topo.landslideZone) { score += 20; factors.push("In mapped landslide-prone zone"); }

  // 4. Rainfall intensity contribution (15 pts max)
  if (weather) {
    const precipNorm = Math.min(weather.precipitation / 40, 1);
    score += precipNorm * 15;
    if (weather.precipitation > 20) factors.push("High rainfall triggering soil movement");
  }

  // 5. Drainage penalty (5 pts)
  if (topo.drainageClass === "Poor") { score += 5; factors.push("Poor slope drainage increasing pore pressure"); }

  return { score: Math.min(score, 100), factors };
}

// ─── Public API: assess risk for all roads ───────────────────

export function assessAllRoads(
  roads: Road[],
  weather: WeatherData | null,
): RoadRiskResult[] {
  return roads.map((road) => {
    const midPos = road.path[Math.floor(road.path.length / 2)] ?? road.path[0];
    const topo = findNearestTopo(midPos);

    const flood = computeFloodRisk(road, weather, topo);
    const landslide = computeLandslideRisk(midPos, weather, topo);

    // Composite: flood is primary concern on roads, landslide secondary
    const compositeRisk = Math.round(flood.score * 0.65 + landslide.score * 0.35);
    const riskLevel = riskLevelFromScore(compositeRisk);

    // Vehicle unsafety
    const THRESHOLDS: Record<string, number> = {
      "Pedestrian": 150, "Bicycle": 150, "Motorcycle": 200,
      "Car": 300, "SUV": 350, "Delivery Van": 350,
      "Bus": 450, "Ambulance": 400, "Fire Truck": 500, "Heavy Rescue Truck": 500,
    };
    const unsafeForVehicles = Object.entries(THRESHOLDS)
      .filter(([, th]) => road.depth > th)
      .map(([v]) => v);

    const recommendation =
      compositeRisk >= 82 ? "Extreme danger — do not enter under any circumstances" :
      compositeRisk >= 65 ? "Severe risk — emergency vehicles only with escort" :
      compositeRisk >= 45 ? "High risk — avoid if possible, heavy vehicles may pass with caution" :
      compositeRisk >= 25 ? "Moderate risk — proceed slowly, monitor conditions" :
      compositeRisk >= 10 ? "Low risk — drive carefully" :
      "Minimal risk — conditions normal";

    return {
      roadId: road.id,
      roadName: road.name,
      floodRiskScore: Math.round(flood.score),
      landslideRiskScore: Math.round(landslide.score),
      compositeRisk,
      riskLevel,
      floodFactors: flood.factors,
      landslideFactors: landslide.factors,
      recommendation,
      unsafeForVehicles,
      waterDepthMm: road.depth,
      predictedRise: flood.predictedRise,
    };
  });
}

// ─── Route-level risk summary ─────────────────────────────────

export function summariseRouteRisk(
  routeName: string,
  routePath: LatLng[],
  allRoadRisks: RoadRiskResult[],
  roads: Road[],
  weather: WeatherData | null,
): RouteRiskSummary {
  // Find which roads are near this route
  const nearbyRisks = allRoadRisks.filter((rr) => {
    const road = roads.find((r) => r.id === rr.roadId);
    if (!road) return false;
    const mid = road.path[Math.floor(road.path.length / 2)] ?? road.path[0];
    return routePath.some(
      ([lat, lng]) => Math.hypot(lat - mid[0], lng - mid[1]) < 0.012,
    );
  });

  if (nearbyRisks.length === 0) {
    return {
      routeName,
      overallRisk: 15,
      riskLevel: "Low",
      maxFloodRisk: 10,
      maxLandslideRisk: 8,
      criticalSegments: 0,
      safeAlternativeExists: true,
      recommendation: "Route appears clear — no monitored flood segments detected nearby",
      landslideAlert: false,
      flashFloodAlert: false,
    };
  }

  const maxFloodRisk = Math.max(...nearbyRisks.map((r) => r.floodRiskScore));
  const maxLandslideRisk = Math.max(...nearbyRisks.map((r) => r.landslideRiskScore));
  const overallRisk = Math.round(
    nearbyRisks.reduce((s, r) => s + r.compositeRisk, 0) / nearbyRisks.length,
  );
  const criticalSegments = nearbyRisks.filter((r) => r.compositeRisk >= 65).length;
  const riskLevel = riskLevelFromScore(overallRisk);

  const landslideAlert = nearbyRisks.some((r) => r.landslideRiskScore >= 55);
  const flashFloodAlert = (weather?.precipitation ?? 0) > 25 || maxFloodRisk >= 70;
  const safeAlternativeExists = nearbyRisks.some((r) => r.compositeRisk < 30);

  const recommendation =
    overallRisk >= 75 ? "Critical: Avoid this route entirely. Use emergency corridors only." :
    overallRisk >= 55 ? "High risk route: Consider safe alternative. Emergency vehicles only." :
    overallRisk >= 35 ? "Moderate risk: Reduce speed, stay alert for sudden depth changes." :
    "Route is manageable — monitor live updates during travel.";

  return {
    routeName,
    overallRisk,
    riskLevel,
    maxFloodRisk,
    maxLandslideRisk,
    criticalSegments,
    safeAlternativeExists,
    recommendation,
    landslideAlert,
    flashFloodAlert,
  };
}
