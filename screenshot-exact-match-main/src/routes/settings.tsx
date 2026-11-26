import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { Users, UserPlus, Trash2, Globe, MessageSquare, Send, Bot, Sparkles, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VEHICLES } from "@/lib/data";
import {
  getFamilyContacts,
  addFamilyContact,
  deleteFamilyContact,
  subscribeFamilyContacts,
  type FamilyContact,
  type RelationshipType,
} from "@/lib/family-contacts";
import {
  MAP_STYLES,
  getMapStyle,
  setMapStyle,
  getTrafficEnabled,
  setTrafficEnabled,
  getRadarEnabled,
  setRadarEnabled,
  getStormsEnabled,
  setStormsEnabled,
  type MapStyle,
} from "@/lib/map-settings";
import {
  getAiApiKey,
  setAiApiKey,
  getAiModel,
  setAiModel,
  AVAILABLE_AI_MODELS,
  testAiConnection,
} from "@/lib/ai-service";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings & Profile — AquaRoute" },
      { name: "description", content: "Manage your profile, vehicle, notifications, map and privacy preferences." },
      { property: "og:title", content: "Settings & Profile — AquaRoute" },
      { property: "og:description", content: "Personalize AquaRoute for safer flood navigation." },
    ],
  }),
  component: Settings,
});

const F = ({ l, children }: { l: string; children: ReactNode }) => (
  <label className="block text-sm font-semibold">
    {l}
    <div className="mt-1">{children}</div>
  </label>
);

const T = ({ l, on = true, onChange }: { l: string; on?: boolean; onChange?: (checked: boolean) => void }) => (
  <label className="tap flex items-center justify-between border-b py-2 cursor-pointer">
    <span>{l}</span>
    <Switch defaultChecked={on} onCheckedChange={onChange} />
  </label>
);

function Sel({ v, opts, onVal }: { v: string; opts: string[]; onVal?: (x: string) => void }) {
  return (
    <Select defaultValue={v} onValueChange={onVal}>
      <SelectTrigger className="h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opts.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function Settings() {
  const [selectedStyle, setSelectedStyle] = useState<MapStyle>(getMapStyle());
  const [trafficOn, setTrafficOn] = useState<boolean>(getTrafficEnabled());
  const [radarOn, setRadarOn] = useState<boolean>(getRadarEnabled());
  const [stormsOn, setStormsOn] = useState<boolean>(getStormsEnabled());
  const [apiKey, setApiKey] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("aquaroute-google-api-key") ?? "";
    }
    return "";
  });

  // AI Copilot State (OpenRouter / Nemotron 3 Ultra)
  const [aiKey, setAiKeyState] = useState<string>(getAiApiKey());
  const [aiModel, setAiModelState] = useState<string>(getAiModel());
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{
    success: boolean;
    model: string;
    message: string;
    latencyMs: number;
  } | null>(null);

  // Family Contacts State
  const [familyContacts, setFamilyContacts] = useState<FamilyContact[]>(() => getFamilyContacts());
  const [fName, setFName] = useState("");
  const [fRelation, setFRelation] = useState<RelationshipType>("Parent");
  const [fPhone, setFPhone] = useState("");
  const [fChannel, setFChannel] = useState<"whatsapp" | "sms" | "both">("whatsapp");

  useEffect(() => {
    return subscribeFamilyContacts(() => {
      setFamilyContacts(getFamilyContacts());
    });
  }, []);

  function handleAddFamily() {
    if (!fName.trim() || !fPhone.trim()) {
      toast.error("Please enter both contact name and phone number");
      return;
    }
    addFamilyContact({
      name: fName.trim(),
      relationship: fRelation,
      phone: fPhone.trim(),
      preferredChannel: fChannel,
      notifyOnSos: true,
    });
    setFName("");
    setFPhone("");
    toast.success("Family emergency contact added");
  }

  const save = (s: string) => () => toast.success(`${s} saved`);

  function saveMapPreferences() {
    setMapStyle(selectedStyle);
    setTrafficEnabled(trafficOn);
    setRadarEnabled(radarOn);
    setStormsEnabled(stormsOn);
    if (typeof window !== "undefined") {
      localStorage.setItem("aquaroute-google-api-key", apiKey.trim());
    }
    toast.success("Map preferences & weather settings updated");
  }

  async function handleTestAi() {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      setAiApiKey(aiKey);
      setAiModel(aiModel);
      const res = await testAiConnection();
      setAiTestResult(res);
      if (res.success) {
        toast.success(`AI Online! Latency: ${res.latencyMs}ms`);
      } else {
        toast.error(`AI Test Notice: ${res.message}`);
      }
    } catch (err: any) {
      toast.error(`AI Error: ${err.message || "Failed"}`);
    } finally {
      setTestingAi(false);
    }
  }

  function handleSaveAi() {
    setAiApiKey(aiKey);
    setAiModel(aiModel);
    toast.success("AI model configuration saved");
  }

  return (
    <div>
      <PageHeader title="Settings & Profile" />
      <Tabs defaultValue="ai" className="mx-auto max-w-3xl p-4 md:p-6">
        <TabsList className="flex h-auto flex-wrap">
          {[
            ["ai", "AI Copilot (Nemotron 3 Ultra)"],
            ["map", "Map & Realtime Weather"],
            ["family", `Family SOS Numbers (${familyContacts.length})`],
            ["user", "User Profile"],
            ["vehicle", "Vehicle Profile"],
            ["notif", "Notifications"],
            ["privacy", "Privacy & Data"],
          ].map(([v, l]) => (
            <TabsTrigger key={v} value={v} className="min-h-10">
              {l}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* AI Copilot & Nemotron Tab */}
        <TabsContent value="ai" className="panel mt-4 space-y-5 p-5">
          <div className="flex items-start justify-between gap-3 border-b pb-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Bot className="size-5 text-primary" /> AI Emergency Copilot Configuration
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Powered by <strong>NVIDIA Nemotron 3 Ultra (free)</strong> via OpenRouter. Delivers real-time emergency triage, hazard risk assessment, and tactical responder briefings.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-safe/15 px-2.5 py-0.5 text-xs font-semibold text-safe">
              <span className="size-1.5 rounded-full bg-safe animate-pulse" /> Live Active
            </span>
          </div>

          {/* Model Selector */}
          <div>
            <label className="block text-sm font-semibold mb-1 flex items-center gap-1.5">
              <Sparkles className="size-4 text-primary" /> Active AI Model
            </label>
            <Select value={aiModel} onValueChange={setAiModelState}>
              <SelectTrigger className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AVAILABLE_AI_MODELS.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name} — {m.description}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Currently configured: <code className="font-mono text-primary font-semibold">{aiModel}</code>
            </p>
          </div>

          {/* API Key */}
          <div>
            <label className="block text-sm font-semibold mb-1">
              OpenRouter / AI API Key
            </label>
            <Input
              type="password"
              className="h-11 font-mono text-xs"
              placeholder="sk-or-v1-..."
              value={aiKey}
              onChange={(e) => setAiKeyState(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              OpenRouter API key is encrypted and stored safely on this device.
            </p>
          </div>

          {/* Live Test & Save Controls */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              type="button"
              variant="default"
              onClick={handleTestAi}
              disabled={testingAi}
              className="gap-2"
            >
              {testingAi ? <Loader2 className="size-4 animate-spin" /> : <Bot className="size-4" />}
              {testingAi ? "Testing Nemotron 3 Ultra..." : "Test AI Live Connection"}
            </Button>
            <Button type="button" variant="outline" onClick={handleSaveAi}>
              Save AI Settings
            </Button>
          </div>

          {/* Live Test Output Display */}
          {aiTestResult && (
            <div
              className={`rounded-lg border p-4 space-y-2 text-xs transition-all ${
                aiTestResult.success
                  ? "border-safe/40 bg-safe/10 text-foreground"
                  : "border-danger/40 bg-danger/10 text-danger"
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <div className="flex items-center gap-2">
                  {aiTestResult.success ? (
                    <CheckCircle2 className="size-4 text-safe" />
                  ) : (
                    <AlertCircle className="size-4 text-danger" />
                  )}
                  <span>
                    {aiTestResult.success ? "AI System Operational" : "AI Connection Notice"}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Latency: {aiTestResult.latencyMs} ms
                </span>
              </div>
              <div className="font-mono text-[11px] text-muted-foreground">
                Model: {aiTestResult.model}
              </div>
              <div className="rounded bg-background/80 p-2.5 font-sans leading-relaxed border">
                {aiTestResult.message}
              </div>
            </div>
          )}

          {/* Features Enabled by AI */}
          <div className="rounded-lg border bg-surface/50 p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Nemotron 3 Ultra Capabilities in AquaRoute
            </h4>
            <ul className="list-disc list-inside space-y-1 text-xs text-muted-foreground">
              <li><strong>Real-time Incident Triage:</strong> Immediate 3-point tactical directives for rescue teams in the Responders tab.</li>
              <li><strong>Dynamic Evacuation Analysis:</strong> Calculates safe corridors avoiding impassable submerged underpasses (&gt;450mm).</li>
              <li><strong>Citywide Flood Situation Reports:</strong> Synthesizes live telemetry and citizen reports into official hazard summaries.</li>
            </ul>
          </div>
        </TabsContent>

        {/* Map Preferences Tab */}
        <TabsContent value="map" className="panel mt-4 space-y-4 p-5">
          <div>
            <label className="block text-sm font-semibold">Default Map Provider</label>
            <Select value={selectedStyle} onValueChange={(val) => setSelectedStyle(val as MapStyle)}>
              <SelectTrigger className="mt-1 h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MAP_STYLES.map((st) => (
                  <SelectItem key={st.id} value={st.id}>
                    {st.label} — {st.description}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3 rounded-lg border p-4 bg-surface/50">
            <h3 className="text-sm font-semibold">Live Overlays</h3>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-sm">Enable Live Google Traffic Overlay by default</span>
              <Switch checked={trafficOn} onCheckedChange={setTrafficOn} />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-sm">Enable Live Rain Doppler Radar Overlay by default</span>
              <Switch checked={radarOn} onCheckedChange={setRadarOn} />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-sm">Enable Live Cyclone &amp; Storm Tracking (ZoomEarth API)</span>
              <Switch checked={stormsOn} onCheckedChange={setStormsOn} />
            </label>
          </div>

          <F l="Custom Google Maps API Key (Optional for private enterprise quota)">
            <Input
              className="h-11 font-mono"
              placeholder="AIzaSy..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Direct Google tile integration is active. Adding an enterprise key is optional for high-throughput accounts.
            </p>
          </F>

          <F l="Default vehicle type">
            <Sel v="Car" opts={VEHICLES.map((v) => v.label)} />
          </F>
          <F l="Units">
            <Sel v="mm" opts={["mm", "cm", "m"]} />
          </F>
          <F l="Language">
            <Sel v="English" opts={["English", "हिन्दी", "मराठी", "தமிழ்"]} />
          </F>
          <F l="Auto-refresh interval">
            <Sel v="30 seconds" opts={["15 seconds", "30 seconds", "1 minute", "5 minutes"]} />
          </F>
          <Button onClick={saveMapPreferences}>Save Map Preferences</Button>
        </TabsContent>

        {/* Family SOS Numbers Tab */}
        <TabsContent value="family" className="panel mt-4 space-y-4 p-5">
          <div className="flex items-start justify-between gap-2 border-b pb-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Users className="size-5 text-primary" /> Family Emergency Contacts
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Save phone numbers for family members. When you press the Emergency SOS button, customized distress alerts containing your real-time 3D location on <strong>Google Earth</strong> and water depth will automatically be sent to these numbers.
              </p>
            </div>
            <span className="rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs font-bold font-mono">
              {familyContacts.length} Saved
            </span>
          </div>

          {/* Add Contact Card */}
          <div className="rounded-lg border bg-surface/60 p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-1.5">
              <UserPlus className="size-4 text-primary" /> Add New Family Member
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Contact Name</label>
                <Input
                  placeholder="e.g. Mom, Dad, Brother, Priya"
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  className="h-10 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Relationship</label>
                <Select
                  value={fRelation}
                  onValueChange={(v) => setFRelation(v as RelationshipType)}
                >
                  <SelectTrigger className="h-10 text-xs">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">
                  Phone Number (with Country Code)
                </label>
                <Input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={fPhone}
                  onChange={(e) => setFPhone(e.target.value)}
                  className="h-10 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Alert Channel</label>
                <Select
                  value={fChannel}
                  onValueChange={(v) => setFChannel(v as "whatsapp" | "sms" | "both")}
                >
                  <SelectTrigger className="h-10 text-xs">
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

            <Button size="sm" className="font-bold text-xs" onClick={handleAddFamily}>
              Save Family Member
            </Button>
          </div>

          {/* List of Contacts */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Configured Emergency Numbers
            </h4>
            {familyContacts.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border bg-surface p-3 text-xs"
              >
                <div>
                  <div className="font-bold flex items-center gap-2">
                    {c.name}
                    <span className="rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                      {c.relationship}
                    </span>
                    <span className="rounded bg-safe/15 text-safe px-2 py-0.5 text-[10px] font-bold">
                      Google Earth 3D Tracking Enabled
                    </span>
                  </div>
                  <div className="font-mono text-muted-foreground mt-0.5">
                    {c.phone} · Dispatched via {c.preferredChannel.toUpperCase()}
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs text-danger hover:bg-danger/10"
                  onClick={() => {
                    deleteFamilyContact(c.id);
                    toast.success(`Removed ${c.name}`);
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}

            {familyContacts.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-6">
                No family emergency contacts registered.
              </p>
            )}
          </div>
        </TabsContent>

        {/* User Profile Tab */}
        <TabsContent value="user" className="panel mt-4 space-y-4 p-5">
          <F l="Name">
            <Input className="h-11" defaultValue="Priya Sharma" />
          </F>
          <F l="Phone number">
            <Input className="h-11" type="tel" defaultValue="+91 98200 12345" />
          </F>
          <F l="Role">
            <Sel v="Citizen" opts={["Citizen", "Emergency Responder", "City Administrator"]} />
          </F>
          <F l="City">
            <Input className="h-11" defaultValue="Bayview City" />
          </F>
          <F l="Emergency contact">
            <Input className="h-11" defaultValue="Rahul Sharma · +91 98200 67890" />
          </F>
          <Button onClick={save("Profile")}>Save Profile</Button>
        </TabsContent>

        {/* Vehicle Profile Tab */}
        <TabsContent value="vehicle" className="panel mt-4 space-y-4 p-5">
          <F l="Vehicle type">
            <Sel v="Car" opts={VEHICLES.map((v) => v.label)} />
          </F>
          <div className="grid gap-4 sm:grid-cols-3">
            <F l="Vehicle height (mm)">
              <Input className="h-11" type="number" defaultValue={1500} />
            </F>
            <F l="Ground clearance (mm)">
              <Input className="h-11" type="number" defaultValue={170} />
            </F>
            <F l="Max safe water depth (mm)">
              <Input className="h-11" type="number" defaultValue={300} />
            </F>
          </div>
          <Button onClick={save("Vehicle profile")}>Save Vehicle Profile</Button>
        </TabsContent>

        {/* Notifications Tab */}
        <TabsContent value="notif" className="panel mt-4 p-5">
          <T l="Flood alerts" />
          <T l="Route warnings" />
          <T l="Hidden hazard alerts" />
          <T l="Offline mode notifications" />
          <T l="Emergency broadcasts" />
          <Button className="mt-4" onClick={save("Notification preferences")}>
            Save
          </Button>
        </TabsContent>

        {/* Privacy Tab */}
        <TabsContent value="privacy" className="panel mt-4 p-5">
          <T l="Share my location with responders" />
          <T l="Make my reports visible to others" />
          <div className="mt-6 rounded border border-danger/50 p-4">
            <h3 className="font-semibold text-danger">Delete account</h3>
            <p className="text-sm text-muted-foreground">
              Permanently removes your profile and saved routes.
            </p>
            <Button
              variant="sos"
              className="mt-3"
              onClick={() => toast.error("Account deletion requested")}
            >
              Delete Account
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
