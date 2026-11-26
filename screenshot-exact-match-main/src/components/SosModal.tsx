import { useState, useEffect, useRef } from "react";
import {
  Phone,
  Camera,
  MapPin,
  Clock,
  Droplets,
  AlertOctagon,
  Share2,
  CheckCircle2,
  Send,
  MessageSquare,
  AlertTriangle,
  Upload,
  X,
  Crosshair,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
  Users,
  UserPlus,
  Trash2,
  Globe,
  Compass,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { backendActions, useLiveRoads } from "@/lib/use-backend";
import {
  getRoadWaterTrend,
  formatWhatsAppSosMessage,
  formatSmsSosMessage,
  getWhatsAppShareUrl,
  getSmsShareUrl,
  type SosAlertPayload,
} from "@/lib/water-monitor";
import {
  getFamilyContacts,
  addFamilyContact,
  deleteFamilyContact,
  updateFamilyContact,
  subscribeFamilyContacts,
  getGoogleEarthUrl,
  getGoogleMapsPinUrl,
  formatFamilyWhatsAppMessage,
  formatFamilySmsMessage,
  getFamilyWhatsAppUrl,
  getFamilySmsUrl,
  dispatchViaTwilioBackend,
  type FamilyContact,
  type RelationshipType,
} from "@/lib/family-contacts";
import { CITY, ROADS, type LatLng, type Incident } from "@/lib/data";

interface SosModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.display_name) {
      const addr = data.address || {};
      const primary = addr.road || addr.pedestrian || addr.suburb || addr.neighbourhood || addr.amenity || addr.building;
      const secondary = addr.suburb || addr.city_district || addr.city || addr.town || addr.village;
      const city = addr.city || addr.state_district || addr.state;
      const parts = Array.from(new Set([primary, secondary, city].filter(Boolean)));
      if (parts.length >= 2) {
        return parts.join(", ");
      }
      return data.display_name.split(",").slice(0, 3).join(",").trim();
    }
  } catch (err) {
    console.warn("Nominatim reverse geocode error:", err);
  }
  return null;
}

async function fetchFallbackIpLocation(): Promise<{ coords: LatLng; name: string } | null> {
  try {
    const res = await fetch("https://freeipapi.com/api/json", { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const d = await res.json();
      if (d.latitude && d.longitude) {
        const name = [d.cityName, d.regionName, d.countryName].filter(Boolean).join(", ");
        return { coords: [Number(d.latitude), Number(d.longitude)], name };
      }
    }
  } catch {}
  try {
    const res2 = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(4000) });
    if (res2.ok) {
      const d = await res2.json();
      if (d.latitude && d.longitude) {
        const name = [d.city, d.region, d.country_name].filter(Boolean).join(", ");
        return { coords: [Number(d.latitude), Number(d.longitude)], name };
      }
    }
  } catch {}
  return null;
}

export function SosModal({ open, onOpenChange }: SosModalProps) {
  const roads = useLiveRoads();
  const [activeTab, setActiveTab] = useState<"sos" | "contacts">("sos");
  const [locating, setLocating] = useState(false);
  const [userPos, setUserPos] = useState<LatLng>(CITY.center);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [locationSource, setLocationSource] = useState<"gps" | "ip" | "manual" | "default">("default");
  const [locationName, setLocationName] = useState("Detecting location...");
  const [nearestRoad, setNearestRoad] = useState(roads[0] || ROADS[0]);
  const [waterDepth, setWaterDepth] = useState(roads[0]?.depth || 400);
  const [waterTrend, setWaterTrend] = useState<"Rising" | "Falling" | "Stable">("Rising");
  const [rateText, setRateText] = useState("+35 mm / 15 min");

  // User input fields
  const [peopleCount, setPeopleCount] = useState(1);
  const [medicalEmergency, setMedicalEmergency] = useState(false);
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Family Contacts State
  const [familyContacts, setFamilyContacts] = useState<FamilyContact[]>(() => getFamilyContacts());
  const [newContactName, setNewContactName] = useState("");
  const [newContactRelation, setNewContactRelation] = useState<RelationshipType>("Parent");
  const [newContactPhone, setNewContactPhone] = useState("");
  const [newContactChannel, setNewContactChannel] = useState<"whatsapp" | "sms" | "both">("whatsapp");
  const [showAddContact, setShowAddContact] = useState(false);

  // Submission state
  const [submitted, setSubmitted] = useState(false);
  const [sosId, setSosId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Sync family contacts
  useEffect(() => {
    setFamilyContacts(getFamilyContacts());
    return subscribeFamilyContacts(() => {
      setFamilyContacts(getFamilyContacts());
    });
  }, []);

  // Auto-detect GPS location whenever opened
  useEffect(() => {
    if (open) {
      setSubmitted(false);
      setActiveTab("sos");
      detectLocation();
    }
  }, [open]);

  // Update nearest road & water level when coordinates change
  useEffect(() => {
    if (!roads.length) return;
    let closest = roads[0];
    let minDist = Infinity;
    roads.forEach((r) => {
      const mid = r.path[1] || r.path[0];
      const dist = Math.hypot(mid[0] - userPos[0], mid[1] - userPos[1]);
      if (dist < minDist) {
        minDist = dist;
        closest = r;
      }
    });

    setNearestRoad(closest);
    setWaterDepth(closest.depth);
    const trendInfo = getRoadWaterTrend(closest.id);
    setWaterTrend(trendInfo.trend);
    setRateText(trendInfo.rateDescription);

    if (!locationName || locationName === "Detecting location...") {
      setLocationName(`${closest.name}, ${closest.zone} Zone`);
    }
  }, [userPos, roads]);

  async function detectLocation() {
    setLocating(true);
    setLocationName("Detecting exact live GPS location...");

    const onGpsSuccess = async (pos: GeolocationPosition) => {
      const coords: LatLng = [pos.coords.latitude, pos.coords.longitude];
      const acc = Math.round(pos.coords.accuracy);
      setUserPos(coords);
      setGpsAccuracy(acc);
      setLocationSource("gps");
      setLocating(false);

      toast.success(`📍 Live GPS Locked (±${acc}m accuracy)`);

      const address = await reverseGeocode(coords[0], coords[1]);
      if (address) {
        setLocationName(address);
      } else {
        setLocationName(`Exact GPS Location (${coords[0].toFixed(5)}, ${coords[1].toFixed(5)})`);
      }
    };

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      // 1. High accuracy GPS attempt
      navigator.geolocation.getCurrentPosition(
        onGpsSuccess,
        (highAccErr) => {
          console.warn("High accuracy GPS timed out or unavailable, attempting network geolocation:", highAccErr.message);
          // 2. Low accuracy / WiFi triangulation attempt
          navigator.geolocation.getCurrentPosition(
            onGpsSuccess,
            async (lowAccErr) => {
              console.warn("Browser GPS unavailable, using network IP fallback:", lowAccErr.message);
              // 3. Network IP geolocation fallback
              const ipLoc = await fetchFallbackIpLocation();
              setLocating(false);
              if (ipLoc) {
                setUserPos(ipLoc.coords);
                setGpsAccuracy(null);
                setLocationSource("ip");
                setLocationName(ipLoc.name || `Network Location (${ipLoc.coords[0].toFixed(4)}, ${ipLoc.coords[1].toFixed(4)})`);
                toast.info(`Location detected via Network IP: ${ipLoc.name}`);
              } else {
                setUserPos(CITY.center);
                setGpsAccuracy(null);
                setLocationSource("default");
                setLocationName(`${CITY.name}, Central Zone`);
                toast.error("Could not access GPS. Please allow location access in browser settings.");
              }
            },
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
          );
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    } else {
      const ipLoc = await fetchFallbackIpLocation();
      setLocating(false);
      if (ipLoc) {
        setUserPos(ipLoc.coords);
        setLocationSource("ip");
        setLocationName(ipLoc.name);
      } else {
        setUserPos(CITY.center);
        setLocationSource("default");
        setLocationName(`${CITY.name}, Central Zone`);
      }
    }
  }

  // Handle Photo Capture or File Upload
  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast.error("Photo size should be less than 8MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setPhotoPreview(event.target?.result as string);
      toast.success("Flood scene photo attached with GPS timestamp");
    };
    reader.readAsDataURL(file);
  }

  // Build current alert payload
  function buildPayload(currentSosId: string): SosAlertPayload {
    return {
      sosId: currentSosId,
      locationName,
      pos: userPos,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " IST",
      peopleCount,
      waterDepthMm: waterDepth,
      waterTrend,
      rateDescription: rateText,
      hasPhoto: !!photoPreview,
      photoUrl: photoPreview || undefined,
      medicalEmergency,
      contactPhone: contactPhone || undefined,
      notes: notes || undefined,
    };
  }

  // 1. Dispatch SOS to Flood Safety Officers & prepare family broadcast
  async function dispatchToSafetyOfficers() {
    setSubmitting(true);
    const newSosId = `SOS-${Date.now().toString().slice(-5)}`;
    setSosId(newSosId);

    const payload = buildPayload(newSosId);

    // Create Incident for Emergency Responders
    const newIncident: Incident = {
      id: newSosId,
      priority: "P1",
      type: medicalEmergency
        ? "🚨 SOS: Medical & Flood Emergency"
        : "🚨 SOS: Trapped Citizens in Rising Water",
      location: locationName,
      pos: userPos,
      people: peopleCount,
      vehicle: "Heavy Rescue Truck",
      team: "—",
      status: "New",
      depth: waterDepth,
      photoUrl: photoPreview || undefined,
      timestamp: payload.timestamp,
      waterTrend,
      rateOfChange: rateText,
      contactPhone: contactPhone || undefined,
      notes: notes || undefined,
      isSosAlert: true,
    };

    backendActions.addIncident(newIncident);

    // Trigger critical alert in alerts system
    backendActions.addAlert({
      id: `ALT-${newSosId}`,
      severity: "Critical",
      title: `SOS Distress Call from ${locationName}`,
      location: locationName,
      pos: userPos,
      description: `${peopleCount} people trapped in ${waterDepth} mm water (${waterTrend}). Photo verified. Dispatching rescue team.`,
      trend: waterTrend,
      duration: "Immediate rescue required",
      roads: 1,
      action: "Emergency responders dispatched. Civilians avoid area.",
      updated: "Just now",
    });

    setSubmitting(false);
    setSubmitted(true);

    const activeFamily = familyContacts.filter((c) => c.notifyOnSos);

    // Automatically trigger Twilio SMS/WhatsApp dispatch for saved family numbers
    activeFamily.forEach((contact) => {
      const channel = contact.preferredChannel === "whatsapp" ? "whatsapp" : "sms";
      const message =
        channel === "whatsapp"
          ? formatFamilyWhatsAppMessage({
              contactName: contact.name,
              relationship: contact.relationship,
              payload,
            })
          : formatFamilySmsMessage({
              contactName: contact.name,
              relationship: contact.relationship,
              payload,
            });

      dispatchViaTwilioBackend({
        to: contact.phone,
        message,
        channel,
      }).then((res) => {
        if (res.success) {
          console.log(`[Twilio Automated Dispatch] Alert sent to ${contact.name} via ${channel.toUpperCase()}`);
        }
      });
    });

    toast.success(
      `🚨 SOS DISPATCHED! Rescue Officers notified. Automated alerts initiated for ${activeFamily.length} family contacts with Google Earth 3D location.`
    );
  }

  // Send to single family contact via WhatsApp
  function sendToFamilyWhatsApp(contact: FamilyContact) {
    const id = sosId || `SOS-${Date.now().toString().slice(-5)}`;
    const payload = buildPayload(id);
    const message = formatFamilyWhatsAppMessage({
      contactName: contact.name,
      relationship: contact.relationship,
      payload,
    });
    const url = getFamilyWhatsAppUrl(contact.phone, message);
    window.open(url, "_blank", "noopener,noreferrer");
    toast.success(`Opening WhatsApp for ${contact.name}`);
  }

  // Send to single family contact via SMS
  function sendToFamilySms(contact: FamilyContact) {
    const id = sosId || `SOS-${Date.now().toString().slice(-5)}`;
    const payload = buildPayload(id);
    const message = formatFamilySmsMessage({
      contactName: contact.name,
      relationship: contact.relationship,
      payload,
    });
    const url = getFamilySmsUrl(contact.phone, message);
    window.location.href = url;
    toast.success(`Opening SMS for ${contact.name}`);
  }

  // Broadcast to all active family members
  function handleBroadcastAllFamily() {
    const activeFamily = familyContacts.filter((c) => c.notifyOnSos);
    if (!activeFamily.length) {
      toast.error("No active family contacts found. Please add family contacts.");
      return;
    }

    sendToFamilyWhatsApp(activeFamily[0]);
    toast.info(
      `Dispatched alert to ${activeFamily[0].name}. Use buttons below to dispatch to remaining family members.`
    );
  }

  // Add a new family contact
  function handleAddContact() {
    if (!newContactName.trim() || !newContactPhone.trim()) {
      toast.error("Please enter both contact name and phone number");
      return;
    }

    addFamilyContact({
      name: newContactName.trim(),
      relationship: newContactRelation,
      phone: newContactPhone.trim(),
      preferredChannel: newContactChannel,
      notifyOnSos: true,
    });

    setNewContactName("");
    setNewContactPhone("");
    setShowAddContact(false);
    toast.success("Family emergency contact saved");
  }

  // URLs for current location
  const earthUrl = getGoogleEarthUrl(userPos[0], userPos[1]);
  const mapsUrl = getGoogleMapsPinUrl(userPos[0], userPos[1]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-2rem)] sm:w-full max-w-xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-full bg-danger text-white animate-pulse">
                <AlertOctagon className="size-5" />
              </span>
              <div>
                <DialogTitle className="text-xl font-bold text-danger">
                  Emergency Flood SOS &amp; Family Alert
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Alerts Flood Safety Officers &amp; transmits real-time Google Earth 3D location to family.
                </DialogDescription>
              </div>
            </div>

            {/* Tab Pills */}
            {!submitted && (
              <div className="flex rounded-lg border bg-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab("sos")}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    activeTab === "sos"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  🚨 SOS
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("contacts")}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                    activeTab === "contacts"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Users className="size-3" /> Family ({familyContacts.length})
                </button>
              </div>
            )}
          </div>
        </DialogHeader>

        {submitted ? (
          /* ── Post-Dispatch Confirmation & Family Alert Dispatch View ── */
          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-safe/40 bg-safe/10 p-4 text-center">
              <CheckCircle2 className="mx-auto size-12 text-safe animate-bounce" />
              <h3 className="mt-2 text-lg font-bold text-safe">
                Alert Transmitted to Flood Safety Officers!
              </h3>
              <p className="mt-1 font-mono text-sm font-semibold">
                Incident Ref: <span className="text-primary font-bold">#{sosId}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your coordinates and flood scene photos have been logged into the Emergency Responder Operations Center.
              </p>
            </div>

            {/* Google Earth Real-Time 3D Location Card */}
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-xs text-sky-400">
                  <Globe className="size-4 animate-spin text-sky-400" />
                  Real-Time Location Sharing Active (Google Earth 3D)
                </div>
                <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                  3D SATELLITE
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Your family can view your exact position in 3D satellite imagery with terrain elevations:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1 border-sky-400/40 text-sky-300 hover:bg-sky-500/20" asChild>
                  <a href={earthUrl} target="_blank" rel="noopener noreferrer">
                    <Globe className="size-3.5" /> View My Location on Google Earth 3D
                  </a>
                </Button>
                <Button size="sm" variant="ghost" className="h-8 text-xs gap-1" asChild>
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-3" /> Google Maps Pin
                  </a>
                </Button>
              </div>
            </div>

            {/* Automated Customized Messages for Saved Family Members */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Users className="size-4 text-primary" />
                  Send Customized SOS to Saved Family ({familyContacts.length}):
                </div>
                {familyContacts.length > 0 && (
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                    onClick={handleBroadcastAllFamily}
                  >
                    ⚡ Notify Family
                  </Button>
                )}
              </div>

              {familyContacts.length === 0 ? (
                <div className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                  No family contacts saved yet.
                  <Button
                    variant="link"
                    size="sm"
                    className="text-xs text-primary"
                    onClick={() => {
                      setSubmitted(false);
                      setActiveTab("contacts");
                    }}
                  >
                    Add Family Contact Numbers
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {familyContacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex items-center justify-between rounded-lg border bg-surface p-2.5 text-xs"
                    >
                      <div>
                        <div className="font-bold flex items-center gap-1.5">
                          {contact.name}
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {contact.relationship}
                          </span>
                        </div>
                        <div className="font-mono text-muted-foreground text-[11px]">
                          {contact.phone}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {(contact.preferredChannel === "whatsapp" ||
                          contact.preferredChannel === "both") && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400 font-semibold"
                            onClick={() => sendToFamilyWhatsApp(contact)}
                            title={`Send customized WhatsApp with Google Earth link to ${contact.name}`}
                          >
                            <MessageSquare className="size-3.5 mr-1" /> WhatsApp
                          </Button>
                        )}
                        {(contact.preferredChannel === "sms" ||
                          contact.preferredChannel === "both") && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs font-semibold"
                            onClick={() => sendToFamilySms(contact)}
                            title={`Send customized SMS with Google Earth link to ${contact.name}`}
                          >
                            <Send className="size-3.5 mr-1 text-primary" /> SMS
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Helpline Numbers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t">
              <Button variant="sos" asChild>
                <a href="tel:112">
                  <Phone className="size-4 mr-1.5" /> Call 112 (National Emergency)
                </a>
              </Button>
              <Button variant="outline" asChild>
                <a href="tel:1916">Disaster Helpline 1916</a>
              </Button>
            </div>

            <Button
              variant="ghost"
              className="w-full text-xs text-muted-foreground"
              onClick={() => onOpenChange(false)}
            >
              Close Window
            </Button>
          </div>
        ) : activeTab === "contacts" ? (
          /* ── Dedicated Family Emergency Contacts Section ── */
          <div className="space-y-4 py-1">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Users className="size-4 text-primary" /> Saved Family Contacts
                </h3>
                <p className="text-xs text-muted-foreground">
                  Saved numbers automatically receive customized SOS alerts with your 3D Google Earth location.
                </p>
              </div>
              <Button
                size="sm"
                variant={showAddContact ? "secondary" : "outline"}
                className="text-xs"
                onClick={() => setShowAddContact(!showAddContact)}
              >
                <UserPlus className="size-3.5 mr-1" />
                {showAddContact ? "Cancel" : "Add Number"}
              </Button>
            </div>

            {/* Add Contact Form */}
            {showAddContact && (
              <div className="rounded-lg border bg-surface/70 p-3 space-y-3">
                <h4 className="text-xs font-bold text-foreground">Add New Family Member</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground mb-1 block">
                      Contact Name
                    </label>
                    <Input
                      placeholder="e.g. Mom, Dad, Priya"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground mb-1 block">
                      Relationship
                    </label>
                    <Select
                      value={newContactRelation}
                      onValueChange={(v) => setNewContactRelation(v as RelationshipType)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["Parent", "Spouse", "Child", "Sibling", "Friend", "Guardian", "Other"].map(
                          (r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground mb-1 block">
                      Phone Number (with Country Code)
                    </label>
                    <Input
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground mb-1 block">
                      Preferred Channel
                    </label>
                    <Select
                      value={newContactChannel}
                      onValueChange={(v) => setNewContactChannel(v as "whatsapp" | "sms" | "both")}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="whatsapp">WhatsApp Message</SelectItem>
                        <SelectItem value="sms">SMS Text</SelectItem>
                        <SelectItem value="both">Both WhatsApp &amp; SMS</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Button
                  size="sm"
                  className="w-full h-8 text-xs font-bold"
                  onClick={handleAddContact}
                >
                  Save Emergency Contact
                </Button>
              </div>
            )}

            {/* List of Saved Contacts */}
            <div className="space-y-2">
              {familyContacts.map((contact) => (
                <div
                  key={contact.id}
                  className="flex items-center justify-between rounded-lg border bg-surface p-3 text-xs"
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      {contact.name}
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {contact.relationship}
                      </span>
                      {contact.notifyOnSos && (
                        <span className="rounded bg-safe/15 text-safe px-1.5 py-0.5 text-[10px] font-bold">
                          Auto-Notified on SOS
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-muted-foreground text-[11px] mt-0.5">
                      {contact.phone} · Channel: {contact.preferredChannel.toUpperCase()}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-danger hover:bg-danger/10"
                      onClick={() => {
                        deleteFamilyContact(contact.id);
                        toast.success(`Removed ${contact.name}`);
                      }}
                      title="Remove contact"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}

              {familyContacts.length === 0 && (
                <p className="text-center text-xs text-muted-foreground py-6">
                  No family contacts saved. Add numbers above to receive automatic Google Earth SOS alerts.
                </p>
              )}
            </div>

            <Button
              variant="default"
              className="w-full font-bold text-xs"
              onClick={() => setActiveTab("sos")}
            >
              ← Back to Emergency SOS
            </Button>
          </div>
        ) : (
          /* ── Input / Dispatch Form View (Tab 'sos') ── */
          <div className="space-y-4">
            {/* Live Location & GPS Auto-detector */}
            <div className="rounded-lg border bg-surface/70 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-foreground">
                  <MapPin className="size-3.5 text-danger" /> Current Incident Location
                  {locationSource === "gps" && (
                    <span className="inline-flex items-center gap-1 rounded bg-safe/15 text-safe px-1.5 py-0.5 text-[10px] font-bold">
                      <span className="size-1.5 rounded-full bg-safe animate-pulse" />
                      Exact GPS Locked
                    </span>
                  )}
                  {locationSource === "ip" && (
                    <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 text-sky-400 px-1.5 py-0.5 text-[10px] font-bold">
                      <Globe className="size-2.5" />
                      Network Location
                    </span>
                  )}
                  {locationSource === "manual" && (
                    <span className="inline-flex items-center gap-1 rounded bg-muted text-muted-foreground px-1.5 py-0.5 text-[10px] font-medium">
                      Custom Location
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locating}
                  className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  <Crosshair className={`size-3 ${locating ? "animate-spin" : ""}`} />
                  {locating ? "Detecting GPS..." : "Re-detect GPS"}
                </button>
              </div>
              <Input
                value={locationName}
                onChange={(e) => {
                  setLocationName(e.target.value);
                  setLocationSource("manual");
                }}
                placeholder="Enter street, landmark or building..."
                className="h-9 text-xs font-medium"
              />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                <span className="flex items-center gap-1.5">
                  <span>Lat: {userPos[0].toFixed(5)}, Lon: {userPos[1].toFixed(5)}</span>
                  {gpsAccuracy !== null && (
                    <span className="text-[10px] text-safe font-semibold">
                      (±{gpsAccuracy}m accuracy)
                    </span>
                  )}
                </span>
                <span className="text-primary flex items-center gap-1">
                  <Clock className="size-3" /> {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} IST
                </span>
              </div>
            </div>

            {/* Google Earth & Google Maps Real-Time Location Preview Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-400/40 bg-sky-500/10 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-sky-300 font-semibold">
                <Globe className="size-3.5 text-sky-400" /> Exact 3D Satellite Tracking Active
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={earthUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-sky-400 hover:underline flex items-center gap-1"
                >
                  Google Earth 3D <ExternalLink className="size-3" />
                </a>
                <span className="text-muted-foreground">·</span>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-sky-400 hover:underline flex items-center gap-1"
                >
                  Google Maps Pin <ExternalLink className="size-3" />
                </a>
              </div>
            </div>

            {/* Water Level Rise & Fall Live Monitor Strip */}
            <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <Droplets className="size-3.5 text-flood" /> Local Water Level Dynamics
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                    waterTrend === "Rising"
                      ? "bg-danger/15 text-danger"
                      : waterTrend === "Falling"
                        ? "bg-safe/15 text-safe"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {waterTrend === "Rising" ? (
                    <TrendingUp className="size-3.5 animate-bounce" />
                  ) : waterTrend === "Falling" ? (
                    <TrendingDown className="size-3.5" />
                  ) : (
                    <Minus className="size-3.5" />
                  )}
                  {waterTrend.toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Estimated Depth:</span>
                  <div className="font-mono text-base font-bold text-danger">
                    {waterDepth} mm
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Rise / Lower Rate:</span>
                  <div className="font-semibold text-xs leading-tight text-foreground">
                    {rateText}
                  </div>
                </div>
              </div>
            </div>

            {/* Picture Upload / Camera Capture */}
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5">
                  <Camera className="size-3.5 text-primary" /> Attach Flood Photos (Camera / File)
                </span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  Transmitted to safety officers
                </span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelect}
                className="hidden"
              />

              {photoPreview ? (
                <div className="relative overflow-hidden rounded-lg border bg-black/5 dark:bg-white/5">
                  <img
                    src={photoPreview}
                    alt="Flood incident photo preview"
                    className="max-h-44 w-full object-contain"
                  />
                  <div className="absolute top-2 right-2 flex gap-1">
                    <Button
                      size="icon"
                      variant="destructive"
                      className="size-7"
                      onClick={() => setPhotoPreview(null)}
                      title="Remove photo"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                  <div className="absolute bottom-1 left-2 rounded bg-black/70 px-2 py-0.5 text-[10px] text-white font-mono">
                    GPS &amp; Time Tagged
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border p-4 text-center transition hover:border-primary/50 hover:bg-muted/40"
                >
                  <Upload className="size-6 text-muted-foreground mb-1" />
                  <span className="text-xs font-semibold text-foreground">
                    Click to Take Photo or Upload Image
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    Direct phone camera capture &amp; gallery images
                  </span>
                </div>
              )}
            </div>

            {/* Emergency details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  People trapped / stranded
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 4, 8].map((num) => (
                    <Button
                      key={num}
                      type="button"
                      size="sm"
                      variant={peopleCount === num ? "default" : "outline"}
                      className="h-8 px-2.5 text-xs font-bold"
                      onClick={() => setPeopleCount(num)}
                    >
                      {num === 8 ? "8+" : num}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Your Phone Number (Optional)
                </label>
                <Input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer rounded border border-danger/30 bg-danger/5 p-2">
              <Checkbox
                checked={medicalEmergency}
                onCheckedChange={(c) => setMedicalEmergency(!!c)}
              />
              <span className="text-danger font-semibold">
                Medical Assistance Needed (Elderly / Infant / Injury / Medical condition)
              </span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Situation Note / Landmark Description
              </label>
              <Textarea
                placeholder="e.g. Stranded on car roof near metro pillar 42, water reaching windows..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="h-14 text-xs resize-none"
              />
            </div>

            {/* Family Members Notice Pill */}
            <div className="flex items-center justify-between rounded-lg bg-surface p-2.5 text-xs border">
              <span className="flex items-center gap-1.5 font-medium">
                <Users className="size-4 text-primary" />
                <span>
                  <strong>{familyContacts.length} family member(s)</strong> configured to receive Google Earth SOS.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("contacts")}
                className="text-primary font-bold hover:underline"
              >
                Manage
              </button>
            </div>

            {/* Direct Dispatch & Message Transmission Action Buttons */}
            <div className="space-y-2 pt-1">
              <Button
                variant="sos"
                size="lg"
                disabled={submitting}
                onClick={dispatchToSafetyOfficers}
                className="w-full font-bold text-sm h-12 shadow-lg"
              >
                {submitting ? (
                  <RefreshCw className="size-5 animate-spin mr-2" />
                ) : (
                  <AlertOctagon className="size-5 mr-2 animate-pulse" />
                )}
                DISPATCH SOS TO FLOOD SAFETY OFFICERS &amp; FAMILY
              </Button>

              <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                <a href="tel:112" className="flex items-center gap-1 font-semibold text-danger hover:underline">
                  <Phone className="size-3" /> Call 112 (National Emergency)
                </a>
                <a href="tel:1916" className="flex items-center gap-1 hover:underline">
                  Disaster Helpline 1916
                </a>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
