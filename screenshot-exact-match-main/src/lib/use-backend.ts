import { useSyncExternalStore } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getDbRoads,
  getDbIncidents,
  getDbHazards,
  getDbReports,
  getDbAlerts,
  getDbPois,
  updateDbRoad,
  toggleRoadClosure,
  updateDbIncident,
  addDbIncident,
  addDbAlert,
  addDbReport,
  updateDbReportStatus,
  subscribeDatabase,
  resetDatabaseToDefaults,
  type CitizenReport,
} from "./db";
import {
  fetchLiveWeather,
  calculateRealWorldRoute,
  type WeatherData,
  type ComputedRouteResult,
} from "./api-services";
import type { Road, Incident, Hazard, Alert, Poi, LatLng } from "./data";

/**
 * Hook to access real-time reactive roads database
 */
export function useLiveRoads(): Road[] {
  return useSyncExternalStore(subscribeDatabase, getDbRoads, () => getDbRoads());
}

/**
 * Hook to access real-time reactive citizen reports
 */
export function useLiveReports(): CitizenReport[] {
  return useSyncExternalStore(subscribeDatabase, getDbReports, () => getDbReports());
}

/**
 * Hook to access real-time emergency incidents
 */
export function useLiveIncidents(): Incident[] {
  return useSyncExternalStore(subscribeDatabase, getDbIncidents, () => getDbIncidents());
}

/**
 * Hook to access hazards
 */
export function useLiveHazards(): Hazard[] {
  return useSyncExternalStore(subscribeDatabase, getDbHazards, () => getDbHazards());
}

/**
 * Hook to access alerts
 */
export function useLiveAlerts(): Alert[] {
  return useSyncExternalStore(subscribeDatabase, getDbAlerts, () => getDbAlerts());
}

/**
 * Hook to access live POIs
 */
export function useLivePois(): Poi[] {
  return useSyncExternalStore(subscribeDatabase, getDbPois, () => getDbPois());
}

/**
 * TanStack Query Hook: Real Live Weather & Precipitation API (Open-Meteo)
 */
export function useLiveWeatherQuery(lat = 19.03, lon = 72.85) {
  return useQuery<WeatherData>({
    queryKey: ["live-weather", lat, lon],
    queryFn: () => fetchLiveWeather(lat, lon),
    refetchInterval: 60000, // refresh every minute
    staleTime: 30000,
  });
}

/**
 * TanStack Query Hook: Real OSRM Routing with Flood Avoidance
 */
export function useCalculateRouteQuery(
  origin: LatLng,
  destination: LatLng,
  vehicleId: string,
  roads: Road[],
  enabled = true,
) {
  return useQuery<{
    safest: ComputedRouteResult;
    fastest: ComputedRouteResult;
    shortest: ComputedRouteResult;
  }>({
    queryKey: ["calculate-route", origin, destination, vehicleId, roads.map((r) => `${r.id}:${r.depth}`).join(",")],
    queryFn: async () => {
      const [safest, fastest, shortest] = await Promise.all([
        calculateRealWorldRoute(origin, destination, vehicleId, roads, "safest"),
        calculateRealWorldRoute(origin, destination, vehicleId, roads, "fastest"),
        calculateRealWorldRoute(origin, destination, vehicleId, roads, "shortest"),
      ]);
      return { safest, fastest, shortest };
    },
    enabled: enabled && !!origin && !!destination,
    staleTime: 60000,
  });
}

// Actions
export const backendActions = {
  updateRoad: updateDbRoad,
  toggleRoadClosure,
  updateIncident: updateDbIncident,
  addIncident: addDbIncident,
  addAlert: addDbAlert,
  submitReport: addDbReport,
  updateReportStatus: updateDbReportStatus,
  resetDatabase: resetDatabaseToDefaults,
};
