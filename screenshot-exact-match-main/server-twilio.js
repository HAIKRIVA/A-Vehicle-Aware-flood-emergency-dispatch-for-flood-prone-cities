/**
 * AquaRoute - Twilio SMS & WhatsApp Backend Dispatch Server
 * ─────────────────────────────────────────────────────────
 * Node.js backend service using the Twilio SDK to dispatch emergency
 * alerts and distress messages to users and family members.
 *
 * Requirements:
 *   npm install twilio
 *
 * Running:
 *   node server-twilio.js
 *
 * Configurable via environment variables or placeholder defaults below:
 *   TWILIO_ACCOUNT_SID
 *   TWILIO_AUTH_TOKEN
 *   TWILIO_PHONE_NUMBER (e.g. +1234567890)
 *   TWILIO_WHATSAPP_NUMBER (e.g. whatsapp:+14155238886)
 *   PORT (default: 5000)
 */

import http from "node:http";
import twilio from "twilio";

// Windows Node.js TLS Certificate fix:
// Avoids 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' on Windows machines when calling api.twilio.com
if (process.platform === "win32") {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

// =========================================================
// TWILIO CREDENTIALS & CONFIGURATION
// =========================================================
const TWILIO_ACCOUNT_SID =
  process.env.TWILIO_ACCOUNT_SID || "";

const TWILIO_AUTH_TOKEN =
  process.env.TWILIO_AUTH_TOKEN || "";

// Configured Twilio phone number for standard SMS
const TWILIO_PHONE_NUMBER =
  process.env.TWILIO_PHONE_NUMBER || "8667095248";

// Twilio WhatsApp Sender (default is Twilio Sandbox)
const TWILIO_WHATSAPP_NUMBER =
  process.env.TWILIO_WHATSAPP_NUMBER || "whatsapp:+14155238886";

const PORT = process.env.PORT || 5000;

// Initialize Twilio client
let twilioClient;
let twilioAccountInfo = null;

try {
  twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
} catch (err) {
  console.warn("⚠️ Twilio client initialization warning:", err.message);
}

/**
 * Normalize phone number to E.164 format (+91...)
 */
function normalizePhoneNumber(rawPhone, defaultCountryCode = "+91") {
  if (!rawPhone) return "";
  let clean = rawPhone.toString().trim().replace(/[\s\-\(\)]/g, "");
  if (clean.startsWith("+")) {
    return clean;
  }
  if (clean.length === 10) {
    return `${defaultCountryCode}${clean}`;
  }
  if (clean.length === 12 && clean.startsWith("91")) {
    return `+${clean}`;
  }
  return `+${clean}`;
}

/**
 * Standard CORS headers to allow frontends (e.g. AquaRoute at localhost:8080)
 * to communicate with this endpoint without CORS issues.
 */
function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

/**
 * Send JSON response
 */
function sendJson(res, statusCode, data) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data, null, 2));
}

/**
 * Parse incoming JSON request body
 */
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
      if (body.length > 1e6) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        const json = body ? JSON.parse(body) : {};
        resolve(json);
      } catch {
        reject(new Error("Invalid JSON body format"));
      }
    });
    req.on("error", reject);
  });
}

/**
 * Check Twilio account state and registered numbers
 */
async function checkTwilioAccount() {
  if (
    !twilioClient ||
    TWILIO_ACCOUNT_SID.includes("PLACEHOLDER") ||
    TWILIO_AUTH_TOKEN.includes("PLACEHOLDER")
  ) {
    return { isSimulated: true };
  }

  try {
    const acc = await twilioClient.api.v2010.accounts(TWILIO_ACCOUNT_SID).fetch();
    const numbers = await twilioClient.incomingPhoneNumbers.list({ limit: 5 });
    const callerIds = await twilioClient.outgoingCallerIds.list({ limit: 5 });

    twilioAccountInfo = {
      friendlyName: acc.friendlyName,
      status: acc.status,
      type: acc.type,
      purchasedNumbers: numbers.map((n) => n.phoneNumber),
      verifiedCallerIds: callerIds.map((c) => c.phoneNumber),
    };
    return twilioAccountInfo;
  } catch (err) {
    console.error("Twilio account verification check failed:", err.message);
    return { error: err.message };
  }
}

/**
 * Send an SMS or WhatsApp message using Twilio SDK
 */
async function sendTwilioMessage({ to, message, channel = "sms" }) {
  // 1. Check if placeholders are present
  if (
    TWILIO_ACCOUNT_SID.includes("PLACEHOLDER") ||
    TWILIO_AUTH_TOKEN.includes("PLACEHOLDER")
  ) {
    console.log(
      `[SIMULATED DISPATCH] Placeholders active. Would send via ${channel.toUpperCase()} to ${to}: "${message.slice(
        0,
        60
      )}..."`
    );
    return {
      simulated: true,
      sid: `SM_SIMULATED_${Date.now()}`,
      status: "queued",
      to,
      channel,
      dateCreated: new Date().toISOString(),
      note: "Dispatched in simulated mode. Real Twilio credentials not detected.",
    };
  }

  // 2. Normalize destination phone number
  const formattedTo = normalizePhoneNumber(to);

  // 3. Prepare sender and recipient based on channel
  let fromNumber = TWILIO_PHONE_NUMBER;
  let toNumber = formattedTo;

  if (channel === "whatsapp") {
    fromNumber = TWILIO_WHATSAPP_NUMBER;
    if (!fromNumber.startsWith("whatsapp:")) {
      fromNumber = `whatsapp:${fromNumber}`;
    }
    if (!toNumber.startsWith("whatsapp:")) {
      toNumber = `whatsapp:${toNumber}`;
    }
  } else {
    // For SMS, ensure from number is in E.164 format if digits
    if (!fromNumber.startsWith("+") && !fromNumber.startsWith("MG")) {
      fromNumber = normalizePhoneNumber(fromNumber);
    }
  }

  // 4. Execute Twilio API call
  try {
    const result = await twilioClient.messages.create({
      body: message,
      from: fromNumber,
      to: toNumber,
    });

    return {
      simulated: false,
      sid: result.sid,
      status: result.status,
      to: result.to,
      from: result.from,
      channel,
      dateCreated: result.dateCreated,
    };
  } catch (err) {
    // Provide diagnostic guidance for known Twilio restriction error codes
    let diagnosticGuide = null;

    if (err.code === 572006) {
      diagnosticGuide =
        "Twilio Trial Account Restriction (Code 572006): Outbound SMS to Indian (+91) numbers cannot contain arbitrary text bodies without an upgraded account or pre-approved templates under TRAI regulations. Please use the Direct WhatsApp or Direct SMS fallback button in the UI, or upgrade your Twilio account.";
    } else if (err.code === 21608) {
      diagnosticGuide = `Unverified Recipient (Code 21608): This Twilio Trial account can only send SMS to numbers verified under 'Verified Caller IDs' in the Twilio Console (Phone Numbers > Manage > Verified Caller IDs). Please verify '${toNumber}'.`;
    } else if (err.code === 21211 || err.code === 21606) {
      diagnosticGuide = `Invalid Sender Number (Code ${err.code}): '${fromNumber}' is not a valid Twilio-owned number. You must get a Twilio phone number from your Twilio Console (Phone Numbers > Manage > Buy a number or Get Trial Number).`;
    } else if (err.code === 21654) {
      diagnosticGuide =
        "Twilio WhatsApp Sandbox (Code 21654): Recipient must first join your Twilio WhatsApp Sandbox by sending 'join <sandbox-word>' to +1 415 523 8886.";
    }

    const enhancedError = new Error(err.message);
    enhancedError.code = err.code || "TWILIO_ERROR";
    enhancedError.diagnostic = diagnosticGuide;
    enhancedError.moreInfo = err.moreInfo;
    enhancedError.to = toNumber;
    enhancedError.from = fromNumber;
    throw enhancedError;
  }
}

// =========================================================
// HTTP SERVER & ENDPOINT HANDLERS
// =========================================================
const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  // Handle preflight OPTIONS request
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  // 1. Health check & Diagnostics: GET / or GET /api/health
  if (req.method === "GET" && (pathname === "/" || pathname === "/api/health")) {
    const acct = twilioAccountInfo || (await checkTwilioAccount());
    return sendJson(res, 200, {
      status: "online",
      service: "AquaRoute Twilio Alert Dispatcher",
      version: "1.1.0",
      configured: {
        accountSidPlaceholder: TWILIO_ACCOUNT_SID.includes("PLACEHOLDER"),
        accountSidPrefix: TWILIO_ACCOUNT_SID.slice(0, 8) + "...",
        smsFrom: TWILIO_PHONE_NUMBER,
        whatsappFrom: TWILIO_WHATSAPP_NUMBER,
      },
      twilioAccount: acct,
      endpoints: {
        sendSms: "POST /api/send-sms { to: string, message: string }",
        sendWhatsapp: "POST /api/send-whatsapp { to: string, message: string }",
        sendAlert: "POST /api/send-alert { to: string, message: string, channel: 'sms'|'whatsapp' }",
      },
      timestamp: new Date().toISOString(),
    });
  }

  // 2. Dispatch Endpoint: POST /api/send-sms, POST /api/send-whatsapp, or POST /api/send-alert
  if (
    req.method === "POST" &&
    (pathname === "/api/send-sms" ||
      pathname === "/api/send-whatsapp" ||
      pathname === "/api/send-alert")
  ) {
    try {
      const payload = await parseJsonBody(req);

      // Extract recipient and message body (accepts 'message' or 'body')
      const to = payload.to || payload.phone || payload.recipient;
      const message = payload.message || payload.body || payload.text;

      // Determine channel
      let channel = payload.channel || "sms";
      if (pathname === "/api/send-whatsapp") {
        channel = "whatsapp";
      }

      // Input validation
      if (!to || typeof to !== "string") {
        return sendJson(res, 400, {
          success: false,
          error: "Missing required parameter 'to' (recipient phone number).",
          example: { to: "+919876543210", message: "Emergency Flood Alert..." },
        });
      }

      if (!message || typeof message !== "string") {
        return sendJson(res, 400, {
          success: false,
          error: "Missing required parameter 'message' (or 'body').",
          example: { to: "+919876543210", message: "Emergency Flood Alert..." },
        });
      }

      // Dispatch via Twilio SDK
      const response = await sendTwilioMessage({
        to,
        message,
        channel,
      });

      return sendJson(res, 200, {
        success: true,
        message: `Alert successfully dispatched via ${channel.toUpperCase()}`,
        data: response,
      });
    } catch (err) {
      console.error(`[Twilio Dispatch Error]:`, err.message, err.code ? `(Code: ${err.code})` : "");
      return sendJson(res, 500, {
        success: false,
        error: err.message || "Failed to dispatch message via Twilio SDK",
        code: err.code || "TWILIO_ERROR",
        diagnostic: err.diagnostic || null,
        moreInfo: err.moreInfo || null,
        recipient: err.to || null,
        sender: err.from || null,
      });
    }
  }

  // 404 for any other route
  return sendJson(res, 404, {
    success: false,
    error: `Endpoint not found: ${req.method} ${pathname}`,
  });
});

// Start server
server.listen(PORT, async () => {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║        AquaRoute Twilio SMS & WhatsApp Dispatcher Server     ║
╠══════════════════════════════════════════════════════════════╣
║  • Endpoint:   http://localhost:${PORT}/api/send-sms             ║
║  • WhatsApp:   http://localhost:${PORT}/api/send-whatsapp        ║
║  • Health:     http://localhost:${PORT}/api/health               ║
║                                                              ║
║  Account SID:  ${TWILIO_ACCOUNT_SID.slice(0, 16)}...        ║
║  From Phone:   ${TWILIO_PHONE_NUMBER}                        ║
║  From WA:      ${TWILIO_WHATSAPP_NUMBER}       ║
╚══════════════════════════════════════════════════════════════╝
  `);

  // Run startup account verification check
  const info = await checkTwilioAccount();
  if (info && !info.isSimulated) {
    console.log(
      `[Twilio Account Status] Active: ${info.friendlyName} | Type: ${info.type} | Twilio Numbers: ${info.purchasedNumbers?.length || 0} | Verified Caller IDs: ${info.verifiedCallerIds?.length || 0}`
    );
    if (!info.purchasedNumbers || info.purchasedNumbers.length === 0) {
      console.warn(
        "⚠️  Note: Your Twilio account has 0 purchased phone numbers. Outbound SMS requires a Twilio-assigned number in your Twilio Console (Phone Numbers > Manage > Buy a number or Get trial number)."
      );
    }
  }
});
