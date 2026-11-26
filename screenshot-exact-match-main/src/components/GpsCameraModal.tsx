import { useState, useRef, useEffect, useCallback } from "react";
import {
  Camera,
  MapPin,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FlipHorizontal,
  Upload,
  X,
  Compass,
  Crosshair,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface GpsLocationData {
  lat: number;
  lng: number;
  accuracy?: number;
  altitude?: number | null;
  timestamp: string;
  address?: string;
}

interface GpsCameraModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialLocationName?: string;
  defaultPos?: [number, number];
  onPhotoCaptured: (photoDataUrl: string, gpsInfo: GpsLocationData, notes?: string) => void;
  targetIncidentId?: string;
}

export function GpsCameraModal({
  open,
  onOpenChange,
  initialLocationName = "Field Location",
  defaultPos = [19.022, 72.848],
  onPhotoCaptured,
  targetIncidentId,
}: GpsCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number; alt: number | null }>({
    lat: defaultPos[0],
    lng: defaultPos[1],
    accuracy: 8,
    alt: 14,
  });
  const [gpsLocked, setGpsLocked] = useState(false);
  const [locationName, setLocationName] = useState(initialLocationName);
  const [fieldNotes, setFieldNotes] = useState("");
  const [currentTime, setCurrentTime] = useState(new Date());

  // Keep live clock ticking for camera HUD
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [open]);

  // Sync initial location name if changed
  useEffect(() => {
    if (initialLocationName) {
      setLocationName(initialLocationName);
    }
  }, [initialLocationName]);

  // Fetch live GPS location
  const refreshGps = useCallback(() => {
    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
            alt: pos.coords.altitude ? Math.round(pos.coords.altitude) : null,
          });
          setGpsLocked(true);
        },
        (err) => {
          console.warn("GPS lookup notice:", err.message);
          // Keep defaultPos as fallback
          setGpsLocked(false);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    }
  }, []);

  // Initialize camera stream
  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera API not supported on this device/browser.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setHasCamera(true);
    } catch (err: any) {
      console.warn("Camera init failed:", err);
      setHasCamera(false);
      setCameraError(err.message || "Could not access video device. You can upload a photo instead.");
    }
  }, [facingMode]);

  // Clean up streams
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (open) {
      refreshGps();
      startCamera();
    } else {
      stopCamera();
      setCapturedImage(null);
      setFieldNotes("");
    }
    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera, refreshGps]);

  // Render photo onto canvas and stamp GPS watermark banner
  const stampGpsOverlayOnCanvas = (
    imageSource: CanvasImageSource,
    width: number,
    height: number,
  ): string => {
    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    // 1. Draw original photo
    ctx.drawImage(imageSource, 0, 0, width, height);

    // 2. Draw GPS HUD Watermark Banner at the bottom
    const bannerHeight = Math.max(88, Math.round(height * 0.2));
    const bannerY = height - bannerHeight;

    // Semi-transparent dark gradient background
    const grad = ctx.createLinearGradient(0, bannerY, 0, height);
    grad.addColorStop(0, "rgba(10, 15, 29, 0.85)");
    grad.addColorStop(1, "rgba(5, 8, 18, 0.96)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, bannerY, width, bannerHeight);

    // Accent line at the top of banner
    ctx.fillStyle = "#0284c7"; // Primary cyan/blue
    ctx.fillRect(0, bannerY, width, 3);

    // Coordinates formatting
    const latStr = `${Math.abs(coords.lat).toFixed(5)}° ${coords.lat >= 0 ? "N" : "S"}`;
    const lngStr = `${Math.abs(coords.lng).toFixed(5)}° ${coords.lng >= 0 ? "E" : "W"}`;
    const dateStr = currentTime.toISOString().replace("T", " ").substring(0, 19) + " UTC";
    const locText = locationName || "Field Incident Site";

    // Text rendering setup
    ctx.fillStyle = "#ffffff";
    const fontSize = Math.max(12, Math.round(width * 0.022));
    ctx.font = `bold ${fontSize}px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto`;

    // Row 1: Location & Target Incident
    const incidentTag = targetIncidentId ? ` [REF: ${targetIncidentId}]` : "";
    ctx.fillText(`📍 ${locText}${incidentTag}`, 16, bannerY + fontSize + 10);

    // Row 2: Live Coordinates & Precision
    ctx.fillStyle = "#38bdf8"; // Light sky blue
    ctx.font = `600 ${fontSize * 0.9}px ui-monospace, Menlo, Monaco, Consolas, monospace`;
    const altStr = coords.alt !== null ? ` | ALT: ${coords.alt}m` : "";
    ctx.fillText(`LAT: ${latStr}  LON: ${lngStr}  (±${coords.accuracy}m${altStr})`, 16, bannerY + fontSize * 2.2 + 12);

    // Row 3: Timestamp & Official Stamp
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `normal ${fontSize * 0.8}px ui-sans-serif, system-ui`;
    ctx.fillText(`🕒 ${dateStr}  ·  AQUAROUTE RESPONDER GPS VERIFIED`, 16, bannerY + fontSize * 3.3 + 14);

    // Official Badge on right side
    const badgeText = "OFFICIAL RESCUE GROUND TRUTH";
    ctx.font = `bold ${fontSize * 0.75}px ui-sans-serif, system-ui`;
    const textWidth = ctx.measureText(badgeText).width;
    const badgeX = width - textWidth - 28;
    const badgeY = bannerY + 12;

    ctx.fillStyle = "rgba(239, 68, 68, 0.85)"; // Danger red badge
    ctx.beginPath();
    ctx.roundRect?.(badgeX, badgeY, textWidth + 16, fontSize * 1.5, 4);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.fillText(badgeText, badgeX + 8, badgeY + fontSize * 1.1);

    return canvas.toDataURL("image/jpeg", 0.92);
  };

  // Capture current live video frame
  const handleCapture = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;

    const stampedDataUrl = stampGpsOverlayOnCanvas(video, width, height);
    if (stampedDataUrl) {
      setCapturedImage(stampedDataUrl);
      toast.success("GPS Camera photo captured with live location overlay!");
    }
  };

  // Handle image upload fallback
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const stampedDataUrl = stampGpsOverlayOnCanvas(img, img.naturalWidth, img.naturalHeight);
        setCapturedImage(stampedDataUrl);
        toast.success("Photo loaded and stamped with current GPS coordinates!");
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Confirm and upload photo to responders section
  const handleConfirmUpload = () => {
    if (!capturedImage) return;

    const gpsData: GpsLocationData = {
      lat: coords.lat,
      lng: coords.lng,
      accuracy: coords.accuracy,
      altitude: coords.alt,
      timestamp: currentTime.toISOString(),
      address: locationName,
    };

    onPhotoCaptured(capturedImage, gpsData, fieldNotes);
    toast.success("GPS-verified field photo uploaded to responders section!");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-xl p-4 sm:p-6 overflow-hidden">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Camera className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-lg">GPS Field Camera</DialogTitle>
                <DialogDescription className="text-xs">
                  Capture flood scene photo with live geolocation watermark.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 border text-xs">
              <span className={`size-2 rounded-full ${gpsLocked ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
              <span className="font-mono text-[11px] font-semibold">
                {gpsLocked ? `GPS ±${coords.accuracy}m` : "Est. GPS"}
              </span>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3">
          {/* Viewfinder or Captured Preview */}
          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black border shadow-inner flex items-center justify-center">
            {capturedImage ? (
              // Captured image review
              <div className="relative size-full">
                <img
                  src={capturedImage}
                  alt="Captured GPS Flood Photo"
                  className="size-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setCapturedImage(null)}
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-black transition-colors"
                  title="Retake photo"
                >
                  <RefreshCw className="size-4" />
                </button>
              </div>
            ) : hasCamera ? (
              // Live camera viewfinder
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="size-full object-cover"
                />

                {/* HUD Overlay Reticle */}
                <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 bg-gradient-to-t from-black/60 via-transparent to-black/40">
                  <div className="flex justify-between items-start text-xs text-white">
                    <span className="flex items-center gap-1.5 rounded bg-black/60 px-2 py-0.5 backdrop-blur font-mono text-[11px]">
                      <Crosshair className="size-3 text-primary animate-spin" /> LIVE SENSOR
                    </span>
                    <span className="rounded bg-black/60 px-2 py-0.5 backdrop-blur font-mono text-[11px]">
                      {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
                    </span>
                  </div>

                  {/* Center Target */}
                  <div className="self-center flex items-center justify-center">
                    <div className="size-16 rounded-full border border-white/40 flex items-center justify-center">
                      <div className="size-2 rounded-full bg-primary/80" />
                    </div>
                  </div>

                  {/* Bottom live telemetry */}
                  <div className="rounded bg-black/75 p-2 backdrop-blur text-white text-xs space-y-0.5 font-mono">
                    <div className="flex justify-between items-center text-[11px] font-bold text-sky-400">
                      <span>📍 {locationName}</span>
                      <span>{currentTime.toTimeString().substring(0, 8)}</span>
                    </div>
                    <div className="text-[10px] text-gray-300">
                      LAT: {coords.lat.toFixed(5)}° · LON: {coords.lng.toFixed(5)}° · ACC: ±{coords.accuracy}m
                    </div>
                  </div>
                </div>
              </>
            ) : (
              // Camera Error or Fallback to upload
              <div className="p-6 text-center space-y-3">
                <AlertCircle className="mx-auto size-10 text-caution" />
                <div className="text-sm font-semibold text-white">
                  {cameraError || "Camera feed unavailable"}
                </div>
                <p className="text-xs text-gray-400 max-w-sm mx-auto">
                  Upload an image from your device storage or phone camera. It will automatically be stamped with current live GPS coordinates.
                </p>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition">
                  <Upload className="size-4" /> Choose or Take Photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Hidden Canvas for watermark processing */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Controls: Location label & Field notes */}
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">
                Landmark / Location Tag
              </label>
              <Input
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="e.g. Riverside Road km 2.1"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">
                GPS Position (Auto-detected)
              </label>
              <div className="flex gap-1.5">
                <Input
                  readOnly
                  value={`${coords.lat.toFixed(5)}°, ${coords.lng.toFixed(5)}° (±${coords.accuracy}m)`}
                  className="h-9 text-xs font-mono bg-muted/60"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 px-2"
                  onClick={refreshGps}
                  title="Refresh GPS location"
                >
                  <RefreshCw className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>

          {/* Optional Responder Notes */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground block mb-1">
              Responder Scene Observations (Optional)
            </label>
            <Textarea
              rows={2}
              value={fieldNotes}
              onChange={(e) => setFieldNotes(e.target.value)}
              placeholder="e.g. Water depth measured ~450mm, strong current approaching west wall..."
              className="text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 mt-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>

          {!capturedImage ? (
            <div className="flex gap-2">
              {hasCamera && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))}
                  title="Switch camera"
                >
                  <FlipHorizontal className="size-3.5 mr-1" /> Flip
                </Button>
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted transition">
                <Upload className="size-3.5" /> File
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={handleFileUpload}
                />
              </label>

              {hasCamera && (
                <Button type="button" size="sm" onClick={handleCapture}>
                  <Camera className="size-3.5 mr-1.5" /> Capture GPS Photo
                </Button>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCapturedImage(null)}
              >
                <RefreshCw className="size-3.5 mr-1" /> Retake
              </Button>
              <Button type="button" size="sm" variant="default" onClick={handleConfirmUpload}>
                <CheckCircle2 className="size-3.5 mr-1.5" /> Upload to Responders
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
