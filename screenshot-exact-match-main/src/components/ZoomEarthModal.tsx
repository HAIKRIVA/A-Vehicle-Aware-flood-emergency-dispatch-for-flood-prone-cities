import { useState } from "react";
import {
  Satellite,
  CloudRain,
  Wind,
  Thermometer,
  Compass,
  ExternalLink,
  ShieldAlert,
  Radio,
  CheckCircle2,
  X,
  Maximize2,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CITY } from "@/lib/data";
import {
  getZoomEarthUrl,
  setMapStyle,
  getMapStyle,
  setRadarEnabled,
  setStormsEnabled,
} from "@/lib/map-settings";
import { useRealtimeWeather, useActiveStorms } from "@/lib/realtime-weather-service";

interface ZoomEarthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  center?: [number, number];
}

const ZOOM_EARTH_MODES = [
  { id: "precipitation", label: "Precipitation", icon: CloudRain, description: "Live rain, storm radar and rainfall intensity" },
  { id: "satellite", label: "Satellite", icon: Satellite, description: "True-color global meteorological satellite cloud cover" },
  { id: "wind-speed", label: "Wind Velocity", icon: Wind, description: "Real-time atmospheric wind streamlines & gale speed" },
  { id: "temperature", label: "Temperature", icon: Thermometer, description: "Global surface thermal map and heat index" },
  { id: "pressure", label: "Pressure", icon: Compass, description: "Barometric sea-level isobars & tropical depression tracking" },
] as const;

export function ZoomEarthModal({
  open,
  onOpenChange,
  center = CITY.center,
}: ZoomEarthModalProps) {
  const [activeMode, setActiveMode] = useState<string>("precipitation");
  const { weather: liveWeather } = useRealtimeWeather(center[0], center[1]);
  const { storms } = useActiveStorms();

  const zoomEarthDirectUrl = getZoomEarthUrl(center[0], center[1], 8, activeMode);

  const handleApplyAsDefault = () => {
    setMapStyle("zoomearth-live");
    setRadarEnabled(true);
    setStormsEnabled(true);
    toast.success("ZoomEarth Realtime Map set as active default on all pages!");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl sm:max-w-3xl max-h-[90vh] flex flex-col p-4 md:p-6 overflow-hidden">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-lg bg-flood/15 text-flood">
                <Satellite className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-lg md:text-xl flex items-center gap-2">
                  ZoomEarth Realtime Weather &amp; Storm Map
                  <span className="rounded-full bg-danger/15 text-danger text-[10px] font-bold px-2 py-0.5 animate-pulse uppercase">
                    Live
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Real-time meteorological satellite telemetry, doppler rain radar &amp; cyclone tracks.
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Live Weather Metrics Strip */}
        {liveWeather && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 my-2 rounded-lg border bg-surface/60 p-2.5 text-xs">
            <div className="rounded bg-card/60 p-1.5 border">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Thermometer className="size-3 text-primary" /> Temp
              </div>
              <div className="font-bold text-sm">{liveWeather.temperature}°C</div>
            </div>
            <div className="rounded bg-card/60 p-1.5 border">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <CloudRain className="size-3 text-flood" /> Rain Rate
              </div>
              <div className="font-bold text-sm">{liveWeather.precipitationRate} mm/h</div>
            </div>
            <div className="rounded bg-card/60 p-1.5 border">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Wind className="size-3 text-safe" /> Wind
              </div>
              <div className="font-bold text-sm truncate">{liveWeather.windSpeed} km/h {liveWeather.windCompass}</div>
            </div>
            <div className="rounded bg-card/60 p-1.5 border">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Compass className="size-3 text-caution" /> Barometer
              </div>
              <div className="font-bold text-sm">{liveWeather.surfacePressure} hPa</div>
            </div>
            <div className="rounded bg-card/60 p-1.5 border col-span-2 sm:col-span-1">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <ShieldAlert className="size-3 text-danger" /> Flood Risk
              </div>
              <div className={`font-bold text-sm ${liveWeather.floodRiskLevel === "Extreme" || liveWeather.floodRiskLevel === "Severe" ? "text-danger" : "text-safe"}`}>
                {liveWeather.floodRiskLevel}
              </div>
            </div>
          </div>
        )}

        {/* Layer Mode Selector Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 py-1">
          {ZOOM_EARTH_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = activeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setActiveMode(mode.id)}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-xs font-semibold transition ${
                  active
                    ? "border-primary bg-primary/10 text-primary shadow-sm"
                    : "border-border bg-card/40 text-muted-foreground hover:bg-muted"
                }`}
              >
                <Icon className="size-4 mb-1" />
                <span className="text-[11px] truncate">{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Cyclones & Tropical Storms Banner (ZoomEarth API) */}
        {storms && storms.length > 0 && (
          <div className="rounded-lg border border-danger/40 bg-danger/10 p-2.5 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-danger animate-ping" />
              <div>
                <span className="font-bold text-danger">Active Cyclones Monitored: </span>
                <span>{storms.map((s) => `${s.name} (${s.category})`).join(" · ")}</span>
              </div>
            </div>
            <a
              href={`https://zoom.earth/storms/${storms[0].id}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 flex items-center gap-1 font-bold text-danger underline hover:text-danger/80"
            >
              Track Storm <ExternalLink className="size-3" />
            </a>
          </div>
        )}

        {/* ZoomEarth Interactive Viewer Display Box */}
        <div className="relative flex-1 min-h-[300px] md:min-h-[340px] rounded-xl border border-border/80 bg-slate-950 overflow-hidden flex flex-col justify-between p-4 space-y-3 shadow-inner">
          {/* Top Bar inside Preview */}
          <div className="flex items-center justify-between text-xs border-b border-white/10 pb-2">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-bold text-white tracking-wide uppercase text-[11px]">
                ZoomEarth Telemetry Engine · {ZOOM_EARTH_MODES.find((m) => m.id === activeMode)?.label}
              </span>
            </div>
            <span className="text-[10px] text-white/60 font-mono">
              Coords: [{center[0].toFixed(3)}, {center[1].toFixed(3)}] · Zoom: 8z
            </span>
          </div>

          {/* Active Storms Visual Card inside Modal */}
          {storms && storms.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-red-400 uppercase tracking-wider flex items-center gap-1.5">
                <Wind className="size-3.5 animate-spin" /> Active Cyclonic Systems Telemetry
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {storms.map((st) => (
                  <div key={st.id} className="rounded-lg border border-red-500/30 bg-red-950/40 p-2.5 text-xs text-white space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-red-200">{st.name}</span>
                      <span className="rounded bg-red-500/20 text-red-300 px-1.5 py-0.2 text-[9px] font-bold uppercase">
                        {st.category}
                      </span>
                    </div>
                    <div className="text-[10px] text-white/70 line-clamp-1">📍 {st.place}</div>
                    <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/10">
                      <span><strong>Winds:</strong> {st.windSpeedKts} kts (gale)</span>
                      <span><strong>Central Press:</strong> {st.pressureMb} hPa</span>
                    </div>
                    {st.track && st.track.length > 0 && (
                      <div className="text-[9px] text-white/50 pt-0.5">
                        Track nodes: {st.track.length} stages (Observed + 24h Forecast)
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Layer Mode Description */}
          <div className="rounded-lg bg-white/5 border border-white/10 p-3 text-xs text-white/80">
            <div className="font-semibold text-white mb-0.5">
              {ZOOM_EARTH_MODES.find((m) => m.id === activeMode)?.label} Realtime Data Feed
            </div>
            <p className="text-[11px] text-white/70">
              {ZOOM_EARTH_MODES.find((m) => m.id === activeMode)?.description}. Renders genuine satellite cloud dynamics, rain reflectivity and atmospheric pressure isobars.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
            <Button size="sm" variant="outline" className="border-white/30 text-white hover:bg-white/10 gap-1.5 text-xs" onClick={handleApplyAsDefault}>
              <CheckCircle2 className="size-3.5 text-emerald-400" /> Set as Default on Map
            </Button>
            <Button size="sm" className="bg-sky-500 hover:bg-sky-600 text-white font-semibold gap-1.5 text-xs" asChild>
              <a href={zoomEarthDirectUrl} target="_blank" rel="noopener noreferrer">
                <Maximize2 className="size-3.5" /> Open Fullscreen at Coordinates <ExternalLink className="size-3" />
              </a>
            </Button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t text-xs text-muted-foreground">
          <span>Real-time feeds refreshed continuously via RainViewer &amp; ZoomEarth APIs.</span>
          <Button size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
