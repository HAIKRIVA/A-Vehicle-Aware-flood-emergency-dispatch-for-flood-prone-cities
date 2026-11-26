import type { LatLng, Road } from "@/lib/data";
import type { MapStyle } from "@/lib/map-settings";

export type { MapStyle } from "@/lib/map-settings";

export interface MapMarker {
  id: string;
  kind: string;
  pos: LatLng;
  label: string;
  info?: string;
}
export interface MapRoute {
  id: number | string;
  path: LatLng[];
  color: string;
  active?: boolean;
  name?: string;
}
export interface FloodMapProps {
  center?: LatLng;
  zoom?: number;
  roads?: Road[];
  markers?: MapMarker[];
  routes?: MapRoute[];
  selectedId?: string | null;
  showDepth?: boolean;
  depthOffset?: number;
  vehicleThreshold?: number;
  mapStyle?: MapStyle;
  showTraffic?: boolean;
  showRadar?: boolean;
  showControls?: boolean;
  onSelect?: (s: { kind: string; id: string }) => void;
  onMapClick?: (pos: LatLng) => void;
  onUserLocationChange?: (pos: LatLng) => void;
}
