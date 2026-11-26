import { describe, expect, it } from "vitest";
import {
  getRoadWaterTrend,
  simulateWaterLevelChange,
  formatWhatsAppSosMessage,
  formatSmsSosMessage,
  formatWaterLevelBroadcastMessage,
  getWhatsAppShareUrl,
  getSmsShareUrl,
  type SosAlertPayload,
} from "@/lib/water-monitor";
import { addDbIncident, getDbIncidents, getDbAlerts } from "@/lib/db";
import { ROADS } from "@/lib/data";

describe("SOS Distress & Water Level Monitor", () => {
  it("determines water level trends and rates for roads", () => {
    const trend = getRoadWaterTrend(ROADS[0].id);
    expect(trend).toBeDefined();
    expect(trend.currentDepthMm).toBe(ROADS[0].depth);
    expect(["Rising", "Falling", "Stable"]).toContain(trend.trend);
    expect(trend.rateDescription).toBeDefined();
  });

  it("simulates water level rise and generates automated alerts for safety officers", () => {
    const initialAlertsCount = getDbAlerts().length;
    const road = ROADS[1];

    const updatedTrend = simulateWaterLevelChange(road.id, 50); // +50 mm rise
    expect(updatedTrend.trend).toBe("Rising");
    expect(updatedTrend.deltaMm).toBeGreaterThanOrEqual(15);

    // Verify alert was added
    const newAlerts = getDbAlerts();
    expect(newAlerts.length).toBeGreaterThan(initialAlertsCount);
    expect(newAlerts[0].title).toContain(road.name);
  });

  it("simulates water level lowering and recede status", () => {
    const road = ROADS[2];
    simulateWaterLevelChange(road.id, -40); // -40 mm drop
    const trend = getRoadWaterTrend(road.id);
    expect(trend.trend).toBe("Falling");
    expect(trend.alertTitle).toContain("Receding");
  });

  it("formats WhatsApp SOS distress payload with location, time, depth and photos", () => {
    const payload: SosAlertPayload = {
      sosId: "SOS-99124",
      victimName: "John Doe",
      contactPhone: "+919876543210",
      locationName: "Marine Drive Underpass",
      pos: [18.949, 72.823],
      timestamp: "18:45 IST",
      peopleCount: 4,
      waterDepthMm: 620,
      waterTrend: "Rising",
      rateDescription: "+40 mm in 15 min",
      hasPhoto: true,
      medicalEmergency: true,
      notes: "Car stalled under bridge",
    };

    const waMsg = formatWhatsAppSosMessage(payload);
    expect(waMsg).toContain("EMERGENCY FLOOD RESCUE SOS");
    expect(waMsg).toContain("#SOS-99124");
    expect(waMsg).toContain("Marine Drive Underpass");
    expect(waMsg).toContain("18.94900, 72.82300");
    expect(waMsg).toContain("620 mm");
    expect(waMsg).toContain("RISING RAPIDLY");
    expect(waMsg).toContain("People Trapped:* 4 persons");
    expect(waMsg).toContain("Medical Assistance Needed");
    expect(waMsg).toContain("Verified flood photo uploaded");
    expect(waMsg).toContain("https://maps.google.com/?q=18.94900,72.82300");
  });

  it("formats SMS SOS message properly", () => {
    const payload: SosAlertPayload = {
      sosId: "SOS-77112",
      locationName: "Koliwada Lane",
      pos: [19.032, 72.838],
      timestamp: "18:50 IST",
      peopleCount: 2,
      waterDepthMm: 500,
      waterTrend: "Rising",
      hasPhoto: true,
      medicalEmergency: false,
    };

    const smsMsg = formatSmsSosMessage(payload);
    expect(smsMsg).toContain("EMERGENCY FLOOD SOS #SOS-77112");
    expect(smsMsg).toContain("500mm (Rising)");
    expect(smsMsg).toContain("People: 2");
  });

  it("generates WhatsApp share URLs with phone number and message", () => {
    const url = getWhatsAppShareUrl("9876543210", "Help needed");
    expect(url).toContain("https://wa.me/9876543210?text=Help%20needed");

    const broadcastUrl = getWhatsAppShareUrl("", "Public Warning");
    expect(broadcastUrl).toContain("https://wa.me/?text=Public%20Warning");
  });

  it("generates SMS URLs compatible with mobile SMS protocols", () => {
    const url = getSmsShareUrl("112", "Emergency flood distress");
    expect(url).toContain("sms:112?body=Emergency%20flood%20distress");
  });

  it("dispatches new SOS incident to safety officers queue with photos and water trend", () => {
    const sosIncident = {
      id: "SOS-TEST-001",
      priority: "P1" as const,
      type: "🚨 SOS: Trapped Citizens in Rising Water",
      location: "East Bridge Approach",
      pos: [19.053, 72.885] as [number, number],
      people: 3,
      vehicle: "Heavy Rescue Truck",
      team: "—",
      status: "New" as const,
      depth: 520,
      photoUrl: "data:image/jpeg;base64,mockphotodata",
      timestamp: "18:55 IST",
      waterTrend: "Rising" as const,
      rateOfChange: "+30 mm/15min",
      contactPhone: "+919988776655",
      isSosAlert: true,
    };

    addDbIncident(sosIncident);

    const incidents = getDbIncidents();
    const found = incidents.find((i) => i.id === "SOS-TEST-001");
    expect(found).toBeDefined();
    expect(found?.priority).toBe("P1");
    expect(found?.photoUrl).toBe("data:image/jpeg;base64,mockphotodata");
    expect(found?.waterTrend).toBe("Rising");
  });
});
