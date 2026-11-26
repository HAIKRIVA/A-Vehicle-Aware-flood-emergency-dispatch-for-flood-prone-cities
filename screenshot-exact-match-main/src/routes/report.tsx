import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  CheckCircle2,
  Upload,
  WifiOff,
  Download,
  FileText,
  Camera,
  Search,
  Filter,
  Layers,
  MapPin,
  Calendar,
  Phone,
  Eye,
  PlusCircle,
  Table,
} from "lucide-react";
import { toast } from "sonner";
import { FloodMap } from "@/components/map/FloodMap";
import { PageHeader, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useConnection, isOffline } from "@/lib/connection";
import { useLiveRoads, useLiveReports, backendActions } from "@/lib/use-backend";
import { ExportReportsModal } from "@/components/ExportReportsModal";
import { GpsCameraModal, type GpsLocationData } from "@/components/GpsCameraModal";
import { exportSingleReportPdf, exportReportsToCsv, exportReportsToPdf } from "@/lib/export-reports";
import type { CitizenReport } from "@/lib/db";

export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [
      { title: "Report a Flood or Hazard — AquaRoute" },
      { name: "description", content: "Tell responders about flooded roads, deep water, open manholes and trapped vehicles." },
      { property: "og:title", content: "Report a Flood or Hazard — AquaRoute" },
      { property: "og:description", content: "Citizen flood reports help emergency teams act faster." },
    ],
  }),
  component: Report,
});

const SEEN = ["Flooded Road", "Deep Water", "Submerged Obstacle", "Open Manhole", "Road Damage", "Trapped Vehicle", "Other"];
const DEPTH = ["Below Ankle", "Ankle Depth", "Knee Depth", "Waist Depth", "More Than Waist Depth"];
const DEFAULT_POS: [number, number] = [19.022, 72.848];

function Report() {
  const conn = useConnection();
  const roads = useLiveRoads();
  const reports = useLiveReports();

  const [activeTab, setActiveTab] = useState<"submit" | "history">("submit");
  const [pos, setPos] = useState<[number, number]>(DEFAULT_POS);
  const [seen, setSeen] = useState("");
  const [depth, setDepth] = useState("");
  const [place, setPlace] = useState("Riverside Road near City Bank");
  const [file, setFile] = useState<string>("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string>("");
  const [share, setShare] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<{ id: string; offline: boolean; reportItem?: CitizenReport } | null>(null);
  const valid = seen && depth && place.trim();

  const [desc, setDesc] = useState("");
  const [phone, setPhone] = useState("");

  // Modals
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [gpsModalOpen, setGpsModalOpen] = useState(false);

  // Filters for Report History table
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");

  function submit() {
    const offline = isOffline(conn);
    const depthMmMap: Record<string, number> = {
      "Below Ankle": 60,
      "Ankle Depth": 120,
      "Knee Depth": 350,
      "Waist Depth": 700,
      "More Than Waist Depth": 1100,
    };

    const reportItem = backendActions.submitReport({
      type: seen,
      waterDepth: depth,
      depthMm: depthMmMap[depth] ?? 300,
      location: place,
      pos,
      description: desc,
      phone,
      photoUrl: photoDataUrl || undefined,
    });

    if (offline) {
      const q = JSON.parse(localStorage.getItem("aquaroute-queue") ?? "[]");
      q.push({ id: reportItem.id, seen, depth, place, at: new Date().toISOString() });
      localStorage.setItem("aquaroute-queue", JSON.stringify(q));
    }
    setConfirm(false);
    setDone({ id: reportItem.id, offline, reportItem });
  }

  // Handle GPS Camera Photo captured
  const handleGpsPhotoCaptured = (dataUrl: string, gps: GpsLocationData) => {
    setPhotoDataUrl(dataUrl);
    setFile("GPS_Watermarked_Photo.jpg");
    setPos([gps.lat, gps.lng]);
    if (gps.address) {
      setPlace(gps.address);
    } else {
      setPlace(`GPS [${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}]`);
    }
    toast.success("GPS Camera photo attached with live coordinates!");
  };

  const filteredReports = reports.filter((r) => {
    const matchesSearch =
      r.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.description && r.description.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === "All" || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto size-16 text-safe" />
        <h1 className="mt-4 text-3xl font-bold">Thank you. Your report has been received.</h1>
        <p className="mt-3 font-mono text-lg font-semibold">Report ID: {done.id}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {seen} · {depth} at {place}
        </p>

        {done.offline && (
          <p className="mt-3 rounded bg-caution/15 p-3 text-caution">
            Saved locally. Will sync when connection returns.
          </p>
        )}

        {/* Report Export Options for citizen */}
        <div className="mt-6 rounded-lg border bg-surface/50 p-4 text-left">
          <h3 className="font-semibold text-sm mb-1 flex items-center gap-1.5">
            <Download className="size-4 text-primary" /> Download or Save Your Report
          </h3>
          <p className="text-xs text-muted-foreground mb-3">
            Keep an official copy with timestamp and GPS coordinates for your records or insurance.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="default"
              onClick={() => {
                if (done.reportItem) {
                  exportSingleReportPdf(done.reportItem);
                } else {
                  exportReportsToPdf(reports.filter((r) => r.id === done.id));
                }
                toast.success("Official PDF receipt downloaded to your Downloads folder");
              }}
            >
              <FileText className="size-4 mr-1.5" /> Download Receipt (PDF)
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = done.reportItem || reports.find((r) => r.id === done.id);
                if (target) {
                  exportReportsToCsv([target], `Report-${target.id}.csv`);
                }
              }}
            >
              <Table className="size-4 mr-1.5" /> Export CSV
            </Button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link to="/map">View report on map</Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDone(null);
              setSeen("");
              setDepth("");
              setPhotoDataUrl("");
              setFile("");
            }}
          >
            Submit another report
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Report a Flood or Hazard"
        subtitle="Citizen reports help emergency responders and fellow residents act faster."
      >
        <div className="flex items-center gap-2">
          {/* Export Report Option in Header */}
          <Button
            variant="outline"
            size="sm"
            className="border-primary/40 font-semibold hover:bg-primary/10"
            onClick={() => setExportModalOpen(true)}
            title="Download or export reports in PDF, CSV, or JSON"
          >
            <Download className="size-4 mr-1.5 text-primary" /> Export Reports
          </Button>

          {/* Toggle between Submit and History */}
          <div className="inline-flex rounded-lg border bg-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("submit")}
              className={`rounded-md px-3 py-1 font-medium transition ${
                activeTab === "submit" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Submit Report
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`rounded-md px-3 py-1 font-medium transition ${
                activeTab === "history" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              View Reports ({reports.length})
            </button>
          </div>
        </div>
      </PageHeader>

      {activeTab === "history" ? (
        /* ─────────────────────────────────────────────────────────────
           REPORT REGISTRY & EXPORT MENU TAB
        ───────────────────────────────────────────────────────────── */
        <div className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border bg-surface/60 p-4">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <Layers className="size-4 text-primary" /> Flood &amp; Hazard Report Archive
              </h2>
              <p className="text-xs text-muted-foreground">
                Browse, verify, or download citizen hazard records. Total {reports.length} reports logged.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => setExportModalOpen(true)}>
                <Download className="size-4 mr-1.5" /> Download / Export All
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveTab("submit")}>
                <PlusCircle className="size-4 mr-1.5" /> New Report
              </Button>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search reports by location, hazard type, or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-md border bg-background px-3 text-xs"
              >
                <option value="All">All Statuses</option>
                <option value="Pending Verification">Pending Verification</option>
                <option value="Verified">Verified</option>
                <option value="Action Taken">Action Taken</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>

          {/* Reports Table */}
          <div className="panel overflow-hidden border">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/60 text-muted-foreground font-semibold">
                  <tr>
                    <th className="p-3">Report ID</th>
                    <th className="p-3">Hazard Type</th>
                    <th className="p-3">Water Depth</th>
                    <th className="p-3">Location &amp; Landmark</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Reported</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredReports.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        No reports matching your search filter.
                      </td>
                    </tr>
                  ) : (
                    filteredReports.map((report) => (
                      <tr key={report.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-3 font-mono font-semibold">{report.id}</td>
                        <td className="p-3 font-medium">{report.type}</td>
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              report.depthMm >= 450
                                ? "text-danger"
                                : report.depthMm >= 200
                                  ? "text-risk"
                                  : "text-safe"
                            }`}
                          >
                            {report.waterDepth}
                            <span className="font-mono text-[10px] text-muted-foreground">({report.depthMm}mm)</span>
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-medium">{report.location}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            GPS [{report.pos[0].toFixed(4)}, {report.pos[1].toFixed(4)}]
                          </div>
                        </td>
                        <td className="p-3">
                          <StatusBadge
                            color={
                              report.status === "Verified"
                                ? "var(--safe)"
                                : report.status === "Action Taken"
                                  ? "var(--primary)"
                                  : report.status === "Resolved"
                                    ? "var(--muted-foreground)"
                                    : "var(--caution)"
                            }
                          >
                            {report.status}
                          </StatusBadge>
                        </td>
                        <td className="p-3 text-muted-foreground">{report.createdAt}</td>
                        <td className="p-3 text-right space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => exportSingleReportPdf(report)}
                            title="Download PDF record"
                          >
                            <FileText className="size-3.5 mr-1 text-primary" /> PDF
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => exportReportsToCsv([report], `${report.id}.csv`)}
                            title="Download CSV"
                          >
                            <Download className="size-3.5 mr-1" /> CSV
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* ─────────────────────────────────────────────────────────────
           SUBMIT REPORT FORM TAB
        ───────────────────────────────────────────────────────────── */
        <div>
          <div
            className={`h-64 border-b md:h-80 relative overflow-hidden transition-all duration-200 ${
              exportModalOpen || gpsModalOpen || confirm ? "opacity-30 pointer-events-none -z-10" : "z-0"
            }`}
            style={{ isolation: "isolate", contain: "paint" }}
          >
            <FloodMap
              roads={roads}
              center={pos}
              zoom={15}
              markers={[{ id: "report-pos", kind: "user", pos: pos, label: place || "Report Location" }]}
              onMapClick={(clickedPos) => {
                setPos(clickedPos);
                setPlace(`GPS [${clickedPos[0].toFixed(4)}, ${clickedPos[1].toFixed(4)}]`);
              }}
              onUserLocationChange={(userPos) => {
                setPos(userPos);
                setPlace(`My GPS [${userPos[0].toFixed(4)}, ${userPos[1].toFixed(4)}]`);
              }}
            />
          </div>

          <form
            className="mx-auto max-w-2xl space-y-6 p-4 md:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) setConfirm(true);
            }}
          >
            {isOffline(conn) && (
              <p className="flex items-center gap-2 rounded bg-caution/15 p-3 text-caution">
                <WifiOff className="size-5" /> You are offline. Reports will be saved on this device.
              </p>
            )}

            <fieldset>
              <legend className="mb-2 font-semibold">What did you see? *</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SEEN.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    variant={seen === s ? "default" : "outline"}
                    onClick={() => setSeen(s)}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 font-semibold">Water depth estimate *</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {DEPTH.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    className="h-auto min-h-11 whitespace-normal"
                    variant={depth === s ? "default" : "outline"}
                    onClick={() => setDepth(s)}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            </fieldset>

            <label className="block font-semibold">
              Road name or nearest landmark *
              <Input className="mt-1 h-11" value={place} onChange={(e) => setPlace(e.target.value)} />
            </label>

            {/* GPS Photo or File Attachment */}
            <div className="space-y-2">
              <label className="block font-semibold">Photo Evidence (Optional)</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* GPS Camera Button */}
                <Button
                  type="button"
                  variant="outline"
                  className="h-14 border-primary/40 bg-primary/5 hover:bg-primary/10 flex items-center justify-center gap-2"
                  onClick={() => setGpsModalOpen(true)}
                >
                  <Camera className="size-5 text-primary" />
                  <div className="text-left">
                    <div className="font-semibold text-xs text-primary">GPS Camera Photo</div>
                    <div className="text-[10px] text-muted-foreground">Stamps live location &amp; coords</div>
                  </div>
                </Button>

                {/* Regular File Upload */}
                <label className="panel tap flex cursor-pointer items-center justify-center gap-2 border-dashed p-3 text-muted-foreground h-14">
                  <Upload className="size-5" />
                  <div className="text-left">
                    <div className="font-semibold text-xs text-foreground truncate max-w-[150px]">
                      {file || "Upload File"}
                    </div>
                    <div className="text-[10px]">Gallery or storage</div>
                  </div>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setFile(f.name);
                        const reader = new FileReader();
                        reader.onload = (ev) => setPhotoDataUrl(ev.target?.result as string);
                        reader.readAsDataURL(f);
                      }
                    }}
                  />
                </label>
              </div>

              {/* Stamped photo preview if available */}
              {photoDataUrl && (
                <div className="relative mt-2 overflow-hidden rounded-lg border bg-black/10">
                  <img
                    src={photoDataUrl}
                    alt="Flood scene preview"
                    className="max-h-48 w-full object-contain bg-black/40"
                  />
                  <div className="p-2 text-xs bg-surface flex items-center justify-between">
                    <span className="font-medium text-primary flex items-center gap-1">
                      <Camera className="size-3.5" /> Photo Attached with GPS Metadata
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 text-xs text-danger"
                      onClick={() => {
                        setPhotoDataUrl("");
                        setFile("");
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <label className="block font-semibold">
              Description (optional)
              <Textarea className="mt-1" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} />
            </label>

            <label className="block font-semibold">
              Contact number (optional)
              <Input
                className="mt-1 h-11"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>

            <label className="tap flex items-center gap-3">
              <Checkbox checked={share} onCheckedChange={(v) => setShare(!!v)} /> This information may be shared with
              emergency responders.
            </label>

            <Button type="submit" size="lg" className="w-full" disabled={!valid}>
              Submit Report
            </Button>
          </form>

          <Dialog open={confirm} onOpenChange={setConfirm}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Submit this report?</DialogTitle>
                <DialogDescription>
                  {seen} · {depth} · {place}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setConfirm(false)}>
                  Edit
                </Button>
                <Button onClick={submit}>Confirm &amp; Submit</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {/* Export Reports Modal Dialog */}
      <ExportReportsModal
        open={exportModalOpen}
        onOpenChange={setExportModalOpen}
        reports={reports}
      />

      {/* GPS Camera Modal */}
      <GpsCameraModal
        open={gpsModalOpen}
        onOpenChange={setGpsModalOpen}
        initialLocationName={place}
        defaultPos={pos}
        onPhotoCaptured={handleGpsPhotoCaptured}
      />
    </div>
  );
}
