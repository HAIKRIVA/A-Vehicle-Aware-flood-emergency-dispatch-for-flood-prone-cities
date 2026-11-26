/**
 * AquaRoute Family Emergency Contacts & Location Sharing Service
 * ───────────────────────────────────────────────────────────────
 * Allows users to register and manage family emergency contacts.
 * Generates automated customized WhatsApp and SMS alert messages
 * featuring real-time location sharing via Google Earth and Google Maps.
 */

import type { LatLng } from "./data";
import type { SosAlertPayload } from "./water-monitor";

export type RelationshipType =
  | "Parent"
  | "Spouse"
  | "Child"
  | "Sibling"
  | "Friend"
  | "Guardian"
  | "Other";

export interface FamilyContact {
  id: string;
  name: string;
  relationship: RelationshipType;
  phone: string;
  preferredChannel: "whatsapp" | "sms" | "both";
  notifyOnSos: boolean;
}

const STORAGE_KEY = "aquaroute_family_contacts";

const DEFAULT_CONTACTS: FamilyContact[] = [
  {
    id: "FC-1",
    name: "Mom (Sarah)",
    relationship: "Parent",
    phone: "+91 98765 11223",
    preferredChannel: "whatsapp",
    notifyOnSos: true,
  },
  {
    id: "FC-2",
    name: "Brother (David)",
    relationship: "Sibling",
    phone: "+91 98234 55667",
    preferredChannel: "both",
    notifyOnSos: true,
  },
];

let cachedContacts: FamilyContact[] | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeFamilyContacts(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function isBrowserStorage(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined" &&
    typeof window.localStorage.getItem === "function"
  );
}

export function getFamilyContacts(): FamilyContact[] {
  if (cachedContacts) return cachedContacts;

  if (isBrowserStorage()) {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        cachedContacts = JSON.parse(stored);
        return cachedContacts || [];
      }
    } catch (e) {
      console.warn("Could not load family contacts from storage:", e);
    }
  }

  cachedContacts = [...DEFAULT_CONTACTS];
  return cachedContacts;
}

export function saveFamilyContacts(contacts: FamilyContact[]): void {
  cachedContacts = contacts;
  if (isBrowserStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
    } catch (e) {
      console.warn("Could not persist family contacts:", e);
    }
  }
  notify();
}

export function addFamilyContact(contact: Omit<FamilyContact, "id">): FamilyContact {
  const contacts = getFamilyContacts();
  const newContact: FamilyContact = {
    ...contact,
    id: `FC-${Date.now().toString().slice(-6)}`,
  };
  saveFamilyContacts([...contacts, newContact]);
  return newContact;
}

export function updateFamilyContact(id: string, patch: Partial<FamilyContact>): void {
  const contacts = getFamilyContacts();
  const updated = contacts.map((c) => (c.id === id ? { ...c, ...patch } : c));
  saveFamilyContacts(updated);
}

export function deleteFamilyContact(id: string): void {
  const contacts = getFamilyContacts();
  saveFamilyContacts(contacts.filter((c) => c.id !== id));
}

// ─────────────────────────────────────────────────────────────
// REAL-TIME LOCATION SHARING: GOOGLE EARTH & GOOGLE MAPS
// ─────────────────────────────────────────────────────────────

/**
 * Generate real-time Google Earth 3D satellite view URL
 * Formats:
 *  1. Search URL: https://earth.google.com/web/search/{lat},{lng}
 *  2. 3D fly-in view: https://earth.google.com/web/@{lat},{lng},100a,1200d,35y,0h,0t,0r
 */
export function getGoogleEarthUrl(lat: number, lng: number): string {
  const latStr = lat.toFixed(5);
  const lngStr = lng.toFixed(5);
  return `https://earth.google.com/web/search/${latStr},${lngStr}/@${latStr},${lngStr},120a,1000d,35y,0h,0t,0r`;
}

/**
 * Generate standard Google Maps coordinate pin URL
 */
export function getGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

// ─────────────────────────────────────────────────────────────
// CUSTOMIZED FAMILY SOS MESSAGE FORMATTERS
// ─────────────────────────────────────────────────────────────

export interface FamilySosMessageOptions {
  contactName: string;
  relationship?: string;
  payload: SosAlertPayload;
}

/**
 * Format customized WhatsApp SOS message addressed specifically to a family member
 * featuring Google Earth 3D real-time location link + water level rise details
 */
export function formatFamilyWhatsAppMessage({
  contactName,
  relationship,
  payload,
}: FamilySosMessageOptions): string {
  const earthUrl = getGoogleEarthUrl(payload.pos[0], payload.pos[1]);
  const mapsUrl = getGoogleMapsPinUrl(payload.pos[0], payload.pos[1]);
  const trendEmoji =
    payload.waterTrend === "Rising"
      ? "🔺 RISING RAPIDLY"
      : payload.waterTrend === "Falling"
        ? "🔻 RECEDING"
        : "⚖️ STABLE";

  const salutation = relationship
    ? `Dear ${contactName} (${relationship}),`
    : `Dear ${contactName},`;

  return `🚨 *EMERGENCY FLOOD RESCUE ALERT* 🚨
━━━━━━━━━━━━━━━━━━━━
${salutation}
*I am in an emergency flood situation and need immediate help!*

🌍 *MY REAL-TIME LOCATION ON GOOGLE EARTH (3D View):*
${earthUrl}

🗺️ *Google Maps Pin:*
${mapsUrl}

📍 *Location Name:* ${payload.locationName}
🌐 *GPS Coordinates:* ${payload.pos[0].toFixed(5)}, ${payload.pos[1].toFixed(5)}
🕒 *Time:* ${payload.timestamp}

🌊 *Water Depth:* ${payload.waterDepthMm} mm
📈 *Water Trend:* ${trendEmoji}
${payload.rateDescription ? `⚡ *Rate of Change:* ${payload.rateDescription}\n` : ""}👥 *People Stranded:* ${payload.peopleCount} ${payload.peopleCount > 1 ? "persons" : "person"}
${payload.medicalEmergency ? "🚑 *CRITICAL: Medical assistance required!*\n" : ""}${payload.hasPhoto ? "📸 *Flood Photo:* Live scene photo captured and transmitted to Rescue Officers.\n" : ""}${payload.notes ? `📝 *My Note:* "${payload.notes}"\n` : ""}━━━━━━━━━━━━━━━━━━━━
_SOS has also been dispatched to Flood Safety Officers (Ref #${payload.sosId})._
*Please track my live location on Google Earth above and alert local rescue services (112 / 1916)!*`;
}

/**
 * Format customized SMS SOS message for family members
 * Includes Google Earth real-time tracking link
 */
export function formatFamilySmsMessage({
  contactName,
  payload,
}: FamilySosMessageOptions): string {
  const earthUrl = getGoogleEarthUrl(payload.pos[0], payload.pos[1]);
  return `EMERGENCY SOS to ${contactName}: I am trapped in a flood at ${payload.locationName}! Water depth: ${payload.waterDepthMm}mm (${payload.waterTrend}). ${payload.peopleCount} people stranded. Track my real-time 3D location on Google Earth: ${earthUrl} - Alert Ref #${payload.sosId}. Call 112!`;
}

/**
 * Generate WhatsApp URL addressed to specific family phone number
 */
export function getFamilyWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const encoded = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

/**
 * Generate native SMS URL addressed to specific family phone number
 */
export function getFamilySmsUrl(phone: string, message: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const encoded = encodeURIComponent(message);
  return cleanPhone
    ? `sms:${cleanPhone}?body=${encoded}`
    : `sms:?body=${encoded}`;
}

/**
 * Dispatch an emergency message via the backend Twilio Node.js service
 */
export async function dispatchViaTwilioBackend({
  to,
  message,
  channel = "sms",
  backendUrl = "http://localhost:5000",
}: {
  to: string;
  message: string;
  channel?: "sms" | "whatsapp";
  backendUrl?: string;
}): Promise<{ success: boolean; sid?: string; simulated?: boolean; error?: string }> {
  try {
    const endpoint = channel === "whatsapp" ? `${backendUrl}/api/send-whatsapp` : `${backendUrl}/api/send-sms`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to, message, channel }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Backend dispatch failed");
    }

    return {
      success: true,
      sid: data.data?.sid,
      simulated: data.data?.simulated,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || "Failed to reach Twilio backend service",
    };
  }
}
