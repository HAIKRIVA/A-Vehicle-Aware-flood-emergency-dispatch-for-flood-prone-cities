import { useState } from "react";
import { Download, FileText, Table, FileCode, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { exportReportsToCsv, exportReportsToJson, exportReportsToPdf } from "@/lib/export-reports";
import type { CitizenReport } from "@/lib/db";

interface ExportReportsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reports: CitizenReport[];
  defaultFilter?: "all" | "verified" | "critical";
}

export function ExportReportsModal({
  open,
  onOpenChange,
  reports,
  defaultFilter = "all",
}: ExportReportsModalProps) {
  const [filter, setFilter] = useState<"all" | "verified" | "critical">(defaultFilter);

  const filteredReports = reports.filter((r) => {
    if (filter === "verified") {
      return r.status === "Verified" || r.status === "Action Taken";
    }
    if (filter === "critical") {
      return r.depthMm >= 450;
    }
    return true;
  });

  const handleExportCsv = () => {
    if (filteredReports.length === 0) {
      toast.error("No reports found matching selected criteria");
      return;
    }
    exportReportsToCsv(filteredReports);
    toast.success(`Exported ${filteredReports.length} reports to CSV spreadsheet`);
    onOpenChange(false);
  };

  const handleExportJson = () => {
    if (filteredReports.length === 0) {
      toast.error("No reports found matching selected criteria");
      return;
    }
    exportReportsToJson(filteredReports);
    toast.success(`Exported ${filteredReports.length} reports to JSON format`);
    onOpenChange(false);
  };

  const handleExportPdf = () => {
    if (filteredReports.length === 0) {
      toast.error("No reports found matching selected criteria");
      return;
    }
    exportReportsToPdf(filteredReports);
    toast.success(`Downloaded official PDF report for ${filteredReports.length} items to your Downloads folder!`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Download className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-xl">Export Flood Reports</DialogTitle>
              <DialogDescription className="text-xs">
                Download verified incident feeds and municipal hazard telemetry.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Filter Selection */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
              Select Dataset Scope
            </label>
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                size="sm"
                variant={filter === "all" ? "default" : "outline"}
                className="text-xs"
                onClick={() => setFilter("all")}
              >
                All Reports ({reports.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={filter === "verified" ? "default" : "outline"}
                className="text-xs"
                onClick={() => setFilter("verified")}
              >
                Verified Only ({reports.filter((r) => r.status === "Verified" || r.status === "Action Taken").length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={filter === "critical" ? "default" : "outline"}
                className="text-xs"
                onClick={() => setFilter("critical")}
              >
                Critical &ge;450mm ({reports.filter((r) => r.depthMm >= 450).length})
              </Button>
            </div>
          </div>

          {/* Export Options Cards */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1">
              Choose Export Format
            </label>

            {/* PDF Option */}
            <button
              type="button"
              onClick={handleExportPdf}
              className="flex w-full items-center justify-between rounded-lg border bg-surface p-3 text-left transition hover:border-primary hover:bg-primary/5 group"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-red-500/10 text-red-500">
                  <FileText className="size-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm group-hover:text-primary transition-colors">
                    Official PDF Document
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Printable summary with municipal seals, headers, and audit details.
                  </div>
                </div>
              </div>
              <Download className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </button>

            {/* CSV Option */}
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex w-full items-center justify-between rounded-lg border bg-surface p-3 text-left transition hover:border-primary hover:bg-primary/5 group"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-500">
                  <Table className="size-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm group-hover:text-primary transition-colors">
                    CSV Spreadsheet (.csv)
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Structured tabular data for Excel, Google Sheets, or GIS tools.
                  </div>
                </div>
              </div>
              <Download className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </button>

            {/* JSON Option */}
            <button
              type="button"
              onClick={handleExportJson}
              className="flex w-full items-center justify-between rounded-lg border bg-surface p-3 text-left transition hover:border-primary hover:bg-primary/5 group"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-500">
                  <FileCode className="size-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm group-hover:text-primary transition-colors">
                    JSON Data Feed (.json)
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Complete machine-readable JSON structure for integrations &amp; APIs.
                  </div>
                </div>
              </div>
              <Download className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </button>
          </div>

          {/* Quick Dataset Preview Info */}
          <div className="rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-safe" /> Ready to export:
            </span>
            <span className="font-mono font-bold text-foreground">
              {filteredReports.length} {filteredReports.length === 1 ? "report" : "reports"} selected
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
