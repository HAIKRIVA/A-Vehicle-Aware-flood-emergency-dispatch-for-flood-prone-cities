/**
 * AquaRoute Water Level Rise & Fall Monitoring and Alert Dispatcher
 * ─────────────────────────────────────────────────────────────────
 * Tracks real-time water level dynamics across monitored road segments:
 *  • Calculates rate of rise or lowering (mm / 15 min)
 *  • Detects critical rapid rise (> +30 mm) vs safe receding (< -20 mm)
 *  • Generates automated emergency alerts for flood safety officers & citizens
 *  • Provides WhatsApp and SMS alert dispatch templates with location, time & photos
 */

import { ROADS, type Road, type LatLng, type Alert, type Severity } from "./data";
import { getDbRoads, updateDbRoad, addDbAlert, addDbIncident } from "./db";

export interface WaterLevelReading {
  timestamp: number; // epoch ms
  depthMm: number;
}

export interface WaterTrendInfo {
  roadId: string;
  roadName: string;
  currentDepthMm: number;
  previousDepthMm: number;
  deltaMm: number;
  trend: "Rising" | "Falling" | "Stable";
  rateDescription: string;
  severity: Severity;
  alertTitle: string;
  actionRecommendation: string;
  lastUpdated: string;
}

// In-memory reading history for roads (persists during session)
const readingHistory = new Map<string, WaterLevelReading[]>();

// Initialize default history for roads
export function initWaterMonitoring(): void {
  const roads = getDbRoads();
  const now = Date.now();
  roads.forEach((road) => {
    if (!readingHistory.has(road.id)) {
      // Simulate reading 15 mins ago based on road characteristics
      const isHighRisk = road.depth > 350;
      const prevDepth = isHighRisk
        ? Math.max(0, road.depth - Math.floor(Math.random() * 50 + 20))
        : Math.max(0, road.depth + Math.floor(Math.random() * 30 - 15));

      readingHistory.set(road.id, [
        { timestamp: now - 15 * 60 * 1000, depthMm: prevDepth },
        { timestamp: now, depthMm: road.depth },
      ]);
    }
  });
}

// Calculate the water level trend for a road segment
export function getRoadWaterTrend(roadId: string): WaterTrendInfo {
  initWaterMonitoring();
  const road = getDbRoads().find((r) => r.id === roadId) || ROADS[0];
  const history = readingHistory.get(road.id) || [];
  const currentDepth = road.depth;
  const previousDepth = history.length > 1 ? history[history.length - 2].depthMm : currentDepth;
  const delta = currentDepth - previousDepth;

  let trend: "Rising" | "Falling" | "Stable" = "Stable";
  let rateDescription = "Water level stable (±5 mm in 15 min)";
  let severity: Severity = "Watch";
  let alertTitle = `${road.name}: Water level stable at ${currentDepth} mm`;
  let actionRecommendation = "Maintain normal vigilance.";

  if (delta >= 15) {
    trend = "Rising";
    if (delta >= 35) {
      rateDescription = `⚠️ RAPID RISE: +${delta} mm in last 15 min`;
      severity = "Critical";
      alertTitle = `🚨 URGENT: Rapid Flood Rise at ${road.name}`;
      actionRecommendation = "Immediate evacuation of low-lying lanes. Do not attempt crossing.";
    } else {
      rateDescription = `Rising: +${delta} mm in last 15 min`;
      severity = currentDepth > 300 ? "Critical" : "Warning";
      alertTitle = `⚠️ Water Level Rising at ${road.name} (${currentDepth} mm)`;
      actionRecommendation = "Vehicles prepare to divert. High-ground alternatives recommended.";
    }
  } else if (delta <= -15) {
    trend = "Falling";
    rateDescription = `🟢 RECEDING: ${delta} mm in last 15 min`;
    severity = currentDepth < 150 ? "Resolved" : "Watch";
    alertTitle = `💧 Floodwater Receding at ${road.name} (Now ${currentDepth} mm)`;
    actionRecommendation = "Road clearing up. High-clearance vehicles can pass with caution.";
  }

  return {
    roadId: road.id,
    roadName: road.name,
    currentDepthMm: currentDepth,
    previousDepthMm: previousDepth,
    deltaMm: delta,
    trend,
    rateDescription,
    severity,
    alertTitle,
    actionRecommendation,
    lastUpdated: "Just now",
  };
}

// Get all monitored roads with their water level trends
export function getAllWaterTrends(): WaterTrendInfo[] {
  initWaterMonitoring();
  const roads = getDbRoads();
  return roads.map((r) => getRoadWaterTrend(r.id));
}

// Simulate a sudden water level rise or lowering at a location
export function simulateWaterLevelChange(roadId: string, deltaMm: number): WaterTrendInfo {
  const road = getDbRoads().find((r) => r.id === roadId);
  if (!road) throw new Error(`Road with ID ${roadId} not found`);

  const prevDepth = road.depth;
  const newDepth = Math.max(0, prevDepth + deltaMm);

  // Update history
  const history = readingHistory.get(roadId) || [];
  history.push({ timestamp: Date.now(), depthMm: newDepth });
  if (history.length > 10) history.shift();
  readingHistory.set(roadId, history);

  // Update in reactive DB
  updateDbRoad(roadId, {
    depth: newDepth,
    verified: "Just now",
  });

  const trendInfo = getRoadWaterTrend(roadId);

  // Automatically trigger an emergency alert for Flood Safety Officers and users!
  if (Math.abs(deltaMm) >= 20 || newDepth >= 400) {
    const alertId = `ALERT-WL-${Date.now().toString().slice(-5)}`;
    addDbAlert({
      id: alertId,
      severity: trendInfo.severity,
      title: trendInfo.alertTitle,
      location: road.name,
      pos: road.path[1] || road.path[0],
      description: `${trendInfo.rateDescription}. Current depth: ${newDepth} mm (was ${prevDepth} mm). ${trendInfo.actionRecommendation}`,
      trend: trendInfo.trend,
      duration: "Next 1–2 hours",
      roads: 1,
      action: trendInfo.actionRecommendation,
      updated: "Just now",
    });
  }

  return trendInfo;
}

// ─────────────────────────────────────────────────────────────────
// SOS DISTRESS & WHATSAPP / SMS ALERT FORMATTERS
// ─────────────────────────────────────────────────────────────────

export interface SosAlertPayload {
  sosId: string;
  victimName?: string;
  contactPhone?: string;
  locationName: string;
  pos: LatLng;
  timestamp: string;
  peopleCount: number;
  waterDepthMm: number;
  waterTrend: "Rising" | "Falling" | "Stable";
  rateDescription?: string;
  hasPhoto: boolean;
  photoUrl?: string;
  medicalEmergency?: boolean;
  notes?: string;
}

/**
 * Format distress message for WhatsApp (with markdown bold/emojis)
 */
export function formatWhatsAppSosMessage(payload: SosAlertPayload): string {
  const mapsUrl = `https://maps.google.com/?q=${payload.pos[0].toFixed(5)},${payload.pos[1].toFixed(5)}`;
  const trendEmoji = payload.waterTrend === "Rising" ? "🔺 RISING RAPIDLY" : payload.waterTrend === "Falling" ? "🔻 RECEDING" : "⚖️ STABLE";

  return `🚨 *EMERGENCY FLOOD RESCUE SOS* 🚨
━━━━━━━━━━━━━━━━━━━━
🆔 *Alert Ref:* #${payload.sosId}
🕒 *Time:* ${payload.timestamp}
📍 *Location:* ${payload.locationName}
🌐 *GPS Coordinates:* ${payload.pos[0].toFixed(5)}, ${payload.pos[1].toFixed(5)}
🗺️ *Live Google Maps:* ${mapsUrl}

🌊 *Water Level:* ${payload.waterDepthMm} mm
📈 *Trend:* ${trendEmoji}
${payload.rateDescription ? `⚡ *Rate:* ${payload.rateDescription}\n` : ""}👥 *People Trapped:* ${payload.peopleCount} ${payload.peopleCount > 1 ? "persons" : "person"}
${payload.medicalEmergency ? "🚑 *CRITICAL: Medical Assistance Needed!*\n" : ""}${payload.hasPhoto ? "📸 *Picture:* Verified flood photo uploaded & tagged to incident.\n" : ""}${payload.contactPhone ? `📞 *Victim Phone:* ${payload.contactPhone}\n` : ""}${payload.notes ? `📝 *Situation Note:* "${payload.notes}"\n` : ""}━━━━━━━━━━━━━━━━━━━━
*FLOOD SAFETY OFFICERS & RESCUE TEAMS DISPATCH REQUIRED IMMEDIATELY.*`;
}

/**
 * Format distress message for SMS (concise plain-text)
 */
export function formatSmsSosMessage(payload: SosAlertPayload): string {
  const mapsUrl = `https://maps.google.com/?q=${payload.pos[0].toFixed(5)},${payload.pos[1].toFixed(5)}`;
  return `EMERGENCY FLOOD SOS #${payload.sosId} at ${payload.timestamp}. Location: ${payload.locationName} (${payload.pos[0].toFixed(4)},${payload.pos[1].toFixed(4)}). Water: ${payload.waterDepthMm}mm (${payload.waterTrend}). People: ${payload.peopleCount}. Medical: ${payload.medicalEmergency ? "YES" : "NO"}. Photo: ${payload.hasPhoto ? "YES" : "NO"}. Map: ${mapsUrl}`;
}

/**
 * Generate direct WhatsApp Web / mobile URL for dispatching alert
 */
export function getWhatsAppShareUrl(phone = "", message: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const encoded = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

/**
 * Generate direct SMS link (`sms:phone?body=...`)
 */
export function getSmsShareUrl(phone = "", message: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const encoded = encodeURIComponent(message);
  // Android & iOS compatibility
  return cleanPhone
    ? `sms:${cleanPhone}?body=${encoded}`
    : `sms:?body=${encoded}`;
}

/**
 * Official Flood Safety Officer WhatsApp Broadcast for water rise/fall warnings
 */
export function formatWaterLevelBroadcastMessage(trend: WaterTrendInfo): string {
  const isRising = trend.trend === "Rising";
  const header = isRising ? "🚨 *FLOOD SAFETY OFFICER URGENT ADVISORY*" : "🟢 *AQUAROUTE ROAD CLEARANCE ADVISORY*";

  return `${header}
━━━━━━━━━━━━━━━━━━━━
📍 *Sector:* ${trend.roadName}
🌊 *Current Water Depth:* ${trend.currentDepthMm} mm
📈 *Trend:* ${trend.rateDescription}
⚠️ *Status:* ${trend.severity.toUpperCase()} ALERT
📢 *Officer Directive:* ${trend.actionRecommendation}
🕒 *Issued:* ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} IST
━━━━━━━━━━━━━━━━━━━━
_Follow official AquaRoute guidance. Do not enter submerged underpasses._`;
}
