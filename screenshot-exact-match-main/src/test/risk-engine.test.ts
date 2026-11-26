import { describe, expect, it } from "vitest";
import {
  assessAllRoads,
  computeFloodRisk,
  computeLandslideRisk,
  findNearestTopo,
  riskLevelFromScore,
  summariseRouteRisk,
  TOPO_POINTS,
} from "@/lib/risk-engine";
import { ROADS, type Road } from "@/lib/data";
import type { WeatherData } from "@/lib/api-services";

const mockWeather: WeatherData = {
  time: "12:00 PM",
  temperature: 28,
  precipitation: 40, // extreme rainfall
  rain: 40,
  weatherCode: 65,
  condition: "Heavy Rain",
  floodRiskLevel: "Severe",
};

describe("Risk Engine", () => {
  it("determines risk levels correctly from numerical scores", () => {
    expect(riskLevelFromScore(5)).toBe("Minimal");
    expect(riskLevelFromScore(15)).toBe("Low");
    expect(riskLevelFromScore(35)).toBe("Moderate");
    expect(riskLevelFromScore(55)).toBe("High");
    expect(riskLevelFromScore(75)).toBe("Severe");
    expect(riskLevelFromScore(90)).toBe("Extreme");
  });

  it("finds the nearest topological point accurately", () => {
    const topo = findNearestTopo([18.943, 72.823]);
    expect(topo).toBeDefined();
    expect(topo?.pos).toEqual([18.943, 72.823]);
    expect(topo?.elevationM).toBe(1.5);
  });

  it("computes flood risk scoring factoring depth, rain, elevation, and drainage", () => {
    const deepRoad: Road = {
      id: "R_TEST",
      name: "Test Flooded Street",
      zone: "South",
      depth: 600,
      path: [[18.943, 72.823], [18.945, 72.824]],
      hazards: ["Strong current", "Open manhole"],
      source: "Sensor",
      verified: "1m ago",
      confidence: "Verified",
    };

    const topo = findNearestTopo([18.943, 72.823]);
    const { score, factors, predictedRise } = computeFloodRisk(deepRoad, mockWeather, topo);

    expect(score).toBeGreaterThan(60);
    expect(factors).toContain("Critical water depth (>450 mm)");
    expect(factors).toContain("Extreme rainfall rate (>35 mm/h)");
    expect(factors).toContain("Poor drainage infrastructure");
    expect(predictedRise).toBeGreaterThan(0);
  });

  it("computes landslide risk for steep, saturated hill slopes", () => {
    // Eastern hill cutting point [19.042, 72.898] with 32° slope and 95% soil saturation
    const pos: [number, number] = [19.042, 72.898];
    const topo = findNearestTopo(pos);
    const { score, factors } = computeLandslideRisk(pos, mockWeather, topo);

    expect(score).toBeGreaterThan(70);
    expect(factors).toContain("Very steep terrain (>25° slope)");
    expect(factors).toContain("Soil at saturation point (>85%)");
    expect(factors).toContain("In mapped landslide-prone zone");
  });

  it("assesses all monitored roads and flags vehicle threshold violations", () => {
    const results = assessAllRoads(ROADS, mockWeather);
    expect(results.length).toBe(ROADS.length);

    const marineUnderpass = results.find((r) => r.roadName.includes("Marine Drive Underpass"));
    expect(marineUnderpass).toBeDefined();
    expect(marineUnderpass?.compositeRisk).toBeGreaterThan(60);
    expect(marineUnderpass?.unsafeForVehicles).toContain("Car");
    expect(marineUnderpass?.unsafeForVehicles).toContain("Pedestrian");
  });

  it("summarises route risk with warnings and alerts", () => {
    const allRisks = assessAllRoads(ROADS, mockWeather);
    const routePath: [number, number][] = [
      [18.943, 72.823],
      [18.95, 72.824],
      [18.96, 72.835],
    ];

    const summary = summariseRouteRisk("Coastal Arterial", routePath, allRisks, ROADS, mockWeather);
    expect(summary.maxFloodRisk).toBeGreaterThan(0);
    expect(summary.flashFloodAlert).toBe(true);
    expect(summary.recommendation).toBeDefined();
  });
});
