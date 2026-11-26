import { describe, expect, it } from "vitest";
import {
  getFamilyContacts,
  addFamilyContact,
  updateFamilyContact,
  deleteFamilyContact,
  getGoogleEarthUrl,
  getGoogleMapsPinUrl,
  formatFamilyWhatsAppMessage,
  formatFamilySmsMessage,
  getFamilyWhatsAppUrl,
  getFamilySmsUrl,
} from "@/lib/family-contacts";
import type { SosAlertPayload } from "@/lib/water-monitor";

describe("Family Contacts & Google Earth Location Sharing", () => {
  it("provides initial family emergency contacts", () => {
    const contacts = getFamilyContacts();
    expect(contacts.length).toBeGreaterThan(0);
    expect(contacts[0].name).toContain("Mom");
    expect(contacts[0].notifyOnSos).toBe(true);
  });

  it("adds, updates, and deletes family contacts", () => {
    const newContact = addFamilyContact({
      name: "Sister (Emily)",
      relationship: "Sibling",
      phone: "+91 99887 76655",
      preferredChannel: "whatsapp",
      notifyOnSos: true,
    });

    expect(newContact.id).toBeDefined();
    let contacts = getFamilyContacts();
    expect(contacts.some((c) => c.id === newContact.id)).toBe(true);

    // Update
    updateFamilyContact(newContact.id, { phone: "+91 99887 00000" });
    contacts = getFamilyContacts();
    const updated = contacts.find((c) => c.id === newContact.id);
    expect(updated?.phone).toBe("+91 99887 00000");

    // Delete
    deleteFamilyContact(newContact.id);
    contacts = getFamilyContacts();
    expect(contacts.some((c) => c.id === newContact.id)).toBe(false);
  });

  it("generates 3D Google Earth real-time location URLs", () => {
    const earthUrl = getGoogleEarthUrl(18.949, 72.823);
    expect(earthUrl).toContain("https://earth.google.com/web/search/18.94900,72.82300");
    expect(earthUrl).toContain("@18.94900,72.82300");
  });

  it("generates Google Maps pin URLs", () => {
    const mapsUrl = getGoogleMapsPinUrl(18.949, 72.823);
    expect(mapsUrl).toBe("https://maps.google.com/?q=18.94900,72.82300");
  });

  it("formats customized family WhatsApp message with Google Earth 3D location", () => {
    const payload: SosAlertPayload = {
      sosId: "SOS-55412",
      locationName: "Marine Drive Underpass, South Zone",
      pos: [18.949, 72.823],
      timestamp: "19:15 IST",
      peopleCount: 3,
      waterDepthMm: 620,
      waterTrend: "Rising",
      rateDescription: "+35 mm in 15 min",
      hasPhoto: true,
      medicalEmergency: true,
      notes: "Trapped near underpass pillar 4",
    };

    const waMsg = formatFamilyWhatsAppMessage({
      contactName: "Sarah",
      relationship: "Parent",
      payload,
    });

    expect(waMsg).toContain("Dear Sarah (Parent)");
    expect(waMsg).toContain("I am in an emergency flood situation and need immediate help!");
    expect(waMsg).toContain("MY REAL-TIME LOCATION ON GOOGLE EARTH (3D View):");
    expect(waMsg).toContain("https://earth.google.com/web/search/18.94900,72.82300");
    expect(waMsg).toContain("Marine Drive Underpass");
    expect(waMsg).toContain("Water Depth:* 620 mm");
    expect(waMsg).toContain("RISING RAPIDLY");
    expect(waMsg).toContain("People Stranded:* 3 persons");
    expect(waMsg).toContain("CRITICAL: Medical assistance required!");
    expect(waMsg).toContain("Ref #SOS-55412");
  });

  it("formats customized family SMS message with Google Earth link", () => {
    const payload: SosAlertPayload = {
      sosId: "SOS-55412",
      locationName: "Marine Drive Underpass",
      pos: [18.949, 72.823],
      timestamp: "19:15 IST",
      peopleCount: 2,
      waterDepthMm: 620,
      waterTrend: "Rising",
      hasPhoto: false,
    };

    const smsMsg = formatFamilySmsMessage({
      contactName: "David",
      payload,
    });

    expect(smsMsg).toContain("EMERGENCY SOS to David");
    expect(smsMsg).toContain("Marine Drive Underpass");
    expect(smsMsg).toContain("Track my real-time 3D location on Google Earth:");
    expect(smsMsg).toContain("https://earth.google.com/web/search/18.94900,72.82300");
  });

  it("generates addressed WhatsApp and SMS dispatch URLs", () => {
    const waUrl = getFamilyWhatsAppUrl("+91 98765 11223", "Emergency alert test");
    expect(waUrl).toContain("https://wa.me/919876511223?text=Emergency%20alert%20test");

    const smsUrl = getFamilySmsUrl("+91 98765 11223", "Emergency alert test");
    expect(smsUrl).toContain("sms:919876511223?body=Emergency%20alert%20test");
  });

  it("handles dispatchViaTwilioBackend against live backend server or graceful network fallback", async () => {
    const { dispatchViaTwilioBackend } = await import("@/lib/family-contacts");
    const result = await dispatchViaTwilioBackend({
      to: "+919876543210",
      message: "Test distress payload with Google Earth link",
      channel: "sms",
      backendUrl: "http://localhost:5000",
    });

    // When backend is running, returns success: true and simulated or real SID
    expect(result).toHaveProperty("success");
    if (result.success) {
      expect(result.sid).toBeDefined();
    } else {
      expect(result.error).toBeDefined();
    }
  });
});
