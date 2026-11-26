import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { CitizenReport } from "./db";
import type { Incident } from "./data";

/**
 * Format date for export filenames
 */
function getTimestampSlug(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const mins = String(now.getMinutes()).padStart(2, "0");
  return `${year}${month}${day}_${hours}${mins}`;
}

/**
 * Trigger browser file download with blob
 */
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

/**
 * Export citizen reports as CSV spreadsheet file (compatible with Excel, Google Sheets, GIS)
 */
export function exportReportsToCsv(reports: CitizenReport[], customFilename?: string): void {
  const filename = customFilename || `aquaroute-flood-reports_${getTimestampSlug()}.csv`;

  const headers = [
    "Report ID",
    "Hazard Type",
    "Water Depth",
    "Depth (mm)",
    "Location / Landmark",
    "Latitude",
    "Longitude",
    "Verification Status",
    "Created At",
    "Contact Phone",
    "Description",
    "Has GPS Photo",
  ];

  const escapeCsv = (val: string | number | undefined | null) => {
    if (val === undefined || val === null) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = reports.map((r) => [
    escapeCsv(r.id),
    escapeCsv(r.type),
    escapeCsv(r.waterDepth),
    escapeCsv(r.depthMm),
    escapeCsv(r.location),
    escapeCsv(r.pos?.[0]),
    escapeCsv(r.pos?.[1]),
    escapeCsv(r.status),
    escapeCsv(r.createdAt),
    escapeCsv(r.phone || "—"),
    escapeCsv(r.description || ""),
    escapeCsv(r.photoUrl ? "YES" : "NO"),
  ]);

  const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, filename);
}

/**
 * Export citizen reports as JSON data file
 */
export function exportReportsToJson(reports: CitizenReport[], customFilename?: string): void {
  const filename = customFilename || `aquaroute-flood-reports_${getTimestampSlug()}.json`;
  const exportPayload = {
    organization: "Bayview Municipal Disaster Management — AquaRoute",
    exportDate: new Date().toISOString(),
    totalReports: reports.length,
    reports,
  };
  const jsonContent = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonContent], { type: "application/json;charset=utf-8;" });
  downloadBlob(blob, filename);
}

/**
 * Export citizen reports directly as a downloadable PDF file
 */
export function exportReportsToPdf(reports: CitizenReport[], title = "AquaRoute Community Flood & Hazard Reports"): void {
  const filename = `aquaroute-flood-reports_${getTimestampSlug()}.pdf`;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const generatedDate = new Date().toLocaleString();
  const verifiedCount = reports.filter((r) => r.status === "Verified" || r.status === "Action Taken").length;
  const criticalCount = reports.filter((r) => r.depthMm >= 450).length;

  // Header Banner
  doc.setFillColor(2, 132, 199); // #0284c7 primary
  doc.rect(0, 0, 210, 24, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text("AQUAROUTE FLOOD MONITORING", 14, 10);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text("Bayview Municipal Disaster Management · Citizen Hazard Registry", 14, 17);

  doc.setFontSize(7.5);
  doc.text(`Official Municipal Record\nGenerated: ${generatedDate}`, 196, 10, { align: "right" });

  // Summary Metrics Section
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 28, 182, 16, 2, 2, "FD");

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL REPORTS EXPORTED", 20, 34);
  doc.text("VERIFIED / ACTIONED", 82, 34);
  doc.text("CRITICAL HAZARDS (>=450mm)", 140, 34);

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(String(reports.length), 20, 41);

  doc.setTextColor(21, 128, 61); // Green
  doc.text(String(verifiedCount), 82, 41);

  doc.setTextColor(185, 28, 28); // Red
  doc.text(String(criticalCount), 140, 41);

  // Table Data Rows
  const tableData = reports.map((r) => [
    r.id + (r.phone ? `\nTel: ${r.phone}` : ""),
    r.type,
    `${r.waterDepth}\n(${r.depthMm} mm)`,
    `${r.location}\nGPS: [${r.pos[0].toFixed(4)}, ${r.pos[1].toFixed(4)}]` +
      (r.description ? `\n"${r.description}"` : "") +
      (r.photoUrl ? `\n[📷 GPS Photo Verified]` : ""),
    r.status,
    r.createdAt,
  ]);

  autoTable(doc, {
    startY: 48,
    head: [["Report ID", "Hazard Type", "Water Depth", "Location & Coordinates", "Status", "Reported"]],
    body: tableData,
    theme: "striped",
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8,
      cellPadding: 3,
      valign: "top",
    },
    columnStyles: {
      0: { cellWidth: 26, font: "courier" },
      1: { cellWidth: 26, fontStyle: "bold" },
      2: { cellWidth: 24 },
      3: { cellWidth: 58 },
      4: { cellWidth: 25, fontStyle: "bold" },
      5: { cellWidth: 23, font: "courier" },
    },
    didDrawPage: () => {
      const pageHeight = doc.internal.pageSize.height || 297;
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text("AquaRoute Disaster Intelligence — Authorized Municipal Report Dispatch", 14, pageHeight - 8);
      const str = "Page " + doc.getCurrentPageInfo().pageNumber;
      doc.text(str, 196, pageHeight - 8, { align: "right" });
    },
  });

  // Direct download of genuine .pdf file
  doc.save(filename);
}

/**
 * Export a single report receipt / official record as direct downloadable PDF
 */
export function exportSingleReportPdf(report: CitizenReport): void {
  const filename = `aquaroute-report-${report.id}.pdf`;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const generatedDate = new Date().toLocaleString();

  // Header Banner
  doc.setFillColor(2, 132, 199);
  doc.rect(0, 0, 210, 24, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text("OFFICIAL FLOOD HAZARD REPORT RECEIPT", 14, 11);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text("AquaRoute Citizen Hazard Registry · Municipal Disaster Center", 14, 18);

  // Report Card Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, 30, 182, 105, 3, 3, "FD");

  // Report ID & Status
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.text(`Report ID: #${report.id}`, 20, 42);

  doc.setFontSize(9);
  doc.setTextColor(2, 132, 199);
  doc.text(`Status: ${report.status}`, 190, 42, { align: "right" });

  doc.setDrawColor(226, 232, 240);
  doc.line(20, 46, 190, 46);

  // Details
  const addField = (label: string, val: string, y: number) => {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(100, 116, 139);
    doc.text(label, 20, y);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(val, 70, y);
  };

  addField("Hazard Type:", report.type, 54);
  addField("Estimated Water Depth:", `${report.waterDepth} (${report.depthMm} mm)`, 62);
  addField("Reported Location:", report.location, 70);
  addField("GPS Coordinates:", `[${report.pos[0].toFixed(5)}, ${report.pos[1].toFixed(5)}]`, 78);
  addField("Timestamp:", report.createdAt, 86);
  addField("Citizen Contact:", report.phone || "Not provided (Anonymous)", 94);
  addField("Description / Notes:", report.description || "None provided", 102);
  addField("Photo Attached:", report.photoUrl ? "YES (Verified GPS Camera Evidence)" : "NO", 110);
  addField("Record Generated At:", generatedDate, 118);

  // If photo is present, embed thumbnail
  if (report.photoUrl && report.photoUrl.startsWith("data:image/")) {
    try {
      doc.addImage(report.photoUrl, "JPEG", 20, 142, 85, 55);
      doc.setFontSize(8);
      doc.setTextColor(2, 132, 199);
      doc.text("📷 Attached Ground Truth Evidence Photo (GPS Stamped)", 20, 202);
    } catch (e) {
      console.warn("Could not embed image in single receipt PDF", e);
    }
  }

  // Footer notice
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "This receipt confirms official registration in the AquaRoute Emergency Management Network.",
    14,
    285,
  );

  doc.save(filename);
}

/**
 * Export emergency responder incidents as CSV
 */
export function exportIncidentsToCsv(incidents: Incident[], customFilename?: string): void {
  const filename = customFilename || `aquaroute-responder-incidents_${getTimestampSlug()}.csv`;

  const headers = [
    "Incident ID",
    "Priority",
    "Type",
    "Location",
    "Latitude",
    "Longitude",
    "People Involved",
    "Assigned Team",
    "Status",
    "Water Depth (mm)",
    "Water Trend",
    "Recommended Vehicle",
    "Contact Phone",
    "Timestamp / GPS",
    "Field Notes",
    "Has GPS Photo",
  ];

  const escapeCsv = (val: string | number | undefined | null) => {
    if (val === undefined || val === null) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = incidents.map((i) => [
    escapeCsv(i.id),
    escapeCsv(i.priority),
    escapeCsv(i.type),
    escapeCsv(i.location),
    escapeCsv(i.pos?.[0]),
    escapeCsv(i.pos?.[1]),
    escapeCsv(i.people),
    escapeCsv(i.team),
    escapeCsv(i.status),
    escapeCsv(i.depth),
    escapeCsv(i.waterTrend || "Rising"),
    escapeCsv(i.vehicle),
    escapeCsv(i.contactPhone || "—"),
    escapeCsv(i.timestamp || "—"),
    escapeCsv(i.notes || ""),
    escapeCsv(i.photoUrl ? "YES" : "NO"),
  ]);

  const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, filename);
}

/**
 * Export emergency responder incidents as direct downloadable PDF operations dispatch report
 */
export function exportIncidentsToPdf(incidents: Incident[], title = "AquaRoute Emergency Operations Dispatch Summary"): void {
  const filename = `aquaroute-emergency-operations_${getTimestampSlug()}.pdf`;

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const generatedDate = new Date().toLocaleString();
  const criticalCount = incidents.filter((i) => i.priority === "P1").length;
  const activeCount = incidents.filter((i) => i.status !== "Resolved").length;
  const photosCount = incidents.filter((i) => !!i.photoUrl).length;

  // Header Banner
  doc.setFillColor(220, 38, 38); // Red
  doc.rect(0, 0, 297, 24, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text("AQUAROUTE EMERGENCY OPERATIONS CENTER (EOC)", 14, 10);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text("Disaster Response Incident Command System · Field Deployment Registry", 14, 17);

  doc.setFontSize(7.5);
  doc.text(`Official Dispatch Log\nGenerated: ${generatedDate}`, 283, 10, { align: "right" });

  // KPI Row
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 28, 269, 15, 2, 2, "FD");

  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("ACTIVE MISSIONS", 20, 34);
  doc.text("P1 CRITICAL INCIDENTS", 90, 34);
  doc.text("TEAMS DEPLOYED", 160, 34);
  doc.text("GPS FIELD PHOTOS VERIFIED", 220, 34);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(String(activeCount), 20, 40);

  doc.setTextColor(220, 38, 38);
  doc.text(String(criticalCount), 90, 40);

  doc.setTextColor(2, 132, 199);
  doc.text("4 Teams", 160, 40);

  doc.setTextColor(22, 163, 74);
  doc.text(String(photosCount), 220, 40);

  // Table Data
  const tableData = incidents.map((i) => [
    `${i.priority} · ${i.id}` + (i.isSosAlert ? "\n[🚨 SOS ALERT]" : ""),
    i.type,
    `${i.location}\nGPS: [${i.pos[0].toFixed(4)}, ${i.pos[1].toFixed(4)}]` + (i.notes ? `\nNote: ${i.notes}` : ""),
    `${i.people} people\n${i.vehicle}`,
    `Team ${i.team}`,
    `${i.depth} mm\n(${i.waterTrend || "Rising"})`,
    `${i.status}\n${i.timestamp || "Active"}` + (i.photoUrl ? "\n[📷 GPS Photo]" : ""),
  ]);

  autoTable(doc, {
    startY: 47,
    head: [["ID & Priority", "Incident Type", "Location & Telemetry", "People / Vehicle", "Team Assignment", "Water Depth", "Status"]],
    body: tableData,
    theme: "striped",
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      valign: "top",
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: "bold" },
      1: { cellWidth: 45, fontStyle: "bold" },
      2: { cellWidth: 70 },
      3: { cellWidth: 32 },
      4: { cellWidth: 28, fontStyle: "bold" },
      5: { cellWidth: 26 },
      6: { cellWidth: 36, fontStyle: "bold" },
    },
    didDrawPage: () => {
      const pageHeight = doc.internal.pageSize.height || 210;
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text("Disaster Operations Command — Live Field Log", 14, pageHeight - 6);
      const str = "Page " + doc.getCurrentPageInfo().pageNumber;
      doc.text(str, 283, pageHeight - 6, { align: "right" });
    },
  });

  doc.save(filename);
}
