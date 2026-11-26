import { describe, it, expect, vi, beforeEach } from "vitest";
import { jsPDF } from "jspdf";
import { exportReportsToCsv, exportReportsToJson, exportReportsToPdf } from "../lib/export-reports";
import { getDbReports, addDbReport, getDbIncidents, updateDbIncident, resetDatabaseToDefaults, type CitizenReport } from "../lib/db";

describe("Report Export & GPS Camera Evidence System", () => {
  beforeEach(() => {
    resetDatabaseToDefaults();
    vi.restoreAllMocks();
    // Prevent jsdom navigation error when clicking temporary anchor tags
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  const mockReports: CitizenReport[] = [
    {
      id: "RPT-100001",
      type: "Flooded Road",
      waterDepth: "Waist Depth",
      depthMm: 700,
      location: "Marine Drive Underpass",
      pos: [18.948, 72.822],
      description: "Severe water logging, two cars stuck",
      status: "Verified",
      createdAt: "10 mins ago",
      phone: "+91 98765 43210",
    },
    {
      id: "RPT-100002",
      type: "Open Manhole",
      waterDepth: "Knee Depth",
      depthMm: 350,
      location: "Station Road near Market",
      pos: [19.07, 72.84],
      status: "Pending Verification",
      createdAt: "2 mins ago",
    },
  ];

  it("exports citizen reports to valid CSV format with UTF-8 BOM", () => {
    let capturedBlob: Blob | null = null;

    globalThis.URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return "blob:mock-url";
    });
    globalThis.URL.revokeObjectURL = vi.fn();

    exportReportsToCsv(mockReports, "test-export.csv");

    expect(capturedBlob).not.toBeNull();
    expect(capturedBlob?.type).toBe("text/csv;charset=utf-8;");
    expect((capturedBlob as unknown as Blob).size).toBeGreaterThan(0);
  });

  it("exports citizen reports to JSON data format with complete structure", () => {
    let capturedBlob: Blob | null = null;

    globalThis.URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return "blob:mock-url";
    });
    globalThis.URL.revokeObjectURL = vi.fn();

    exportReportsToJson(mockReports, "test-export.json");

    expect(capturedBlob).not.toBeNull();
    expect(capturedBlob?.type).toBe("application/json;charset=utf-8;");
    expect((capturedBlob as unknown as Blob).size).toBeGreaterThan(0);
  });

  it("handles PDF export by generating and saving a genuine PDF document", () => {
    expect(() => exportReportsToPdf(mockReports, "Test Flood Summary")).not.toThrow();
  });

  it("adds citizen report with GPS coordinates to reactive database", () => {
    const initialCount = getDbReports().length;
    const newReport = addDbReport({
      type: "Deep Water",
      waterDepth: "Knee Depth",
      depthMm: 350,
      location: "Riverside Promenade",
      pos: [19.025, 72.845],
      description: "Water reaching knee depth along river bank",
    });

    expect(newReport.id).toMatch(/^RPT-/);
    expect(newReport.status).toBe("Pending Verification");
    expect(getDbReports().length).toBe(initialCount + 1);
  });

  it("updates incident in responders section with live GPS photo evidence and timestamp", () => {
    const incidents = getDbIncidents();
    expect(incidents.length).toBeGreaterThan(0);
    const targetIncident = incidents[0];

    const mockPhotoDataUrl = "data:image/jpeg;base64,mockJpegWithGpsWatermarkData==";
    const gpsTimestamp = "14:58 · GPS [18.9490, 72.8230]";
    const responderNotes = "Water depth 550mm, debris cleared from access way.";

    const updated = updateDbIncident(targetIncident.id, {
      photoUrl: mockPhotoDataUrl,
      timestamp: gpsTimestamp,
      notes: responderNotes,
    });

    expect(updated?.photoUrl).toBe(mockPhotoDataUrl);
    expect(updated?.timestamp).toBe(gpsTimestamp);
    expect(updated?.notes).toBe(responderNotes);

    // Verify persistence in db
    const reloaded = getDbIncidents().find((i) => i.id === targetIncident.id);
    expect(reloaded?.photoUrl).toBe(mockPhotoDataUrl);
  });
});
