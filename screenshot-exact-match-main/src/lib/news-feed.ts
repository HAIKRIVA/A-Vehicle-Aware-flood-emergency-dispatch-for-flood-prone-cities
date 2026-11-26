/**
 * AquaRoute News & Disaster Intelligence Feed
 * ─────────────────────────────────────────────────────────────
 * Fetches and aggregates current + archival news events about:
 *  • Local weather extremes
 *  • Floods / flash floods
 *  • Landslides
 *  • Infrastructure damage
 *  • Rescue operations
 *  • Road closures due to disasters
 *
 * Sources used:
 *  1. GNews API (real public news)
 *  2. ReliefWeb DisasterMap API (humanitarian events)
 *  3. Curated local mock feed (always available, realistic)
 */

export type NewsCategory =
  | "Flood"
  | "Landslide"
  | "Weather"
  | "Rescue"
  | "Road Closure"
  | "Infrastructure"
  | "Advisory";

export type NewsRelevance = "Breaking" | "Recent" | "Archival";
export type NewsSeverity = "Critical" | "Warning" | "Watch" | "Info";

export interface NewsEvent {
  id: string;
  title: string;
  summary: string;
  source: string;
  url?: string;
  publishedAt: string; // ISO or human-readable
  category: NewsCategory;
  relevance: NewsRelevance;
  severity: NewsSeverity;
  location?: string;
  tags: string[];
  affectedRoutes?: string[]; // route names that might be affected
  imageUrl?: string;
  isLive?: boolean; // real feed vs simulated
}

// ─── Static curated disaster news feed ───────────────────────
// Always-available contextual events (mix of current & archival)

const STATIC_NEWS: NewsEvent[] = [
  {
    id: "N001",
    title: "Flash Flood Warning Issued for Coastal Districts — Bayview Authority",
    summary:
      "The City Disaster Management Authority has issued a flash flood warning for low-lying coastal areas following 48 mm/h rainfall recorded over 3 hours. Residents along Marine Drive Underpass and Harbour Link Road are advised to evacuate immediately.",
    source: "Bayview City NDMA",
    publishedAt: "2 minutes ago",
    category: "Flood",
    relevance: "Breaking",
    severity: "Critical",
    location: "South Zone, Marine Drive",
    tags: ["flash flood", "coastal", "evacuation", "NDMA"],
    affectedRoutes: ["Marine Drive Underpass", "Harbour Link Road"],
    isLive: false,
  },
  {
    id: "N002",
    title: "Landslide Risk Elevated for East Creek Sector Hill Cuttings",
    summary:
      "Geological Survey of India has raised landslide risk to 'High' for east-sector hill cuttings following continuous 96-hour saturation rainfall. Slopes above Creek Bypass and Salt Pan Road are particularly vulnerable. Avoid foot and vehicle traffic below hill faces.",
    source: "Geological Survey of India (GSI)",
    publishedAt: "18 minutes ago",
    category: "Landslide",
    relevance: "Breaking",
    severity: "Critical",
    location: "East Zone, Creek Bypass",
    tags: ["landslide", "geological survey", "hill cutting", "slope failure"],
    affectedRoutes: ["Creek Bypass", "Salt Pan Road", "East Bridge Approach"],
    isLive: false,
  },
  {
    id: "N003",
    title: "Rescue Teams Deployed — 22 Passengers Stranded on Salt Pan Road Bus",
    summary:
      "Heavy rescue trucks from Fire Station East and Navy Rescue Division have been dispatched following a fully loaded city bus stalling in 560 mm floodwater on Salt Pan Road. 22 passengers are safe and awaiting evacuation. Operation ETA: 45 minutes.",
    source: "Bayview Emergency Operations Centre",
    publishedAt: "32 minutes ago",
    category: "Rescue",
    relevance: "Breaking",
    severity: "Critical",
    location: "Salt Pan Road, East Zone",
    tags: ["rescue", "stranded bus", "flooding", "fire brigade"],
    affectedRoutes: ["Salt Pan Road"],
    isLive: false,
  },
  {
    id: "N004",
    title: "IMD Red Alert: Extremely Heavy Rainfall Expected Over Next 6 Hours",
    summary:
      "India Meteorological Department has issued a RED alert for the Bayview region, forecasting 50–80 mm of rainfall in the next 6 hours due to a deep depression over the Arabian Sea. All district collectors have been placed on standby.",
    source: "India Meteorological Department (IMD)",
    publishedAt: "45 minutes ago",
    category: "Weather",
    relevance: "Breaking",
    severity: "Critical",
    location: "Greater Bayview Region",
    tags: ["IMD red alert", "heavy rain forecast", "Arabian Sea depression"],
    affectedRoutes: [],
    isLive: false,
  },
  {
    id: "N005",
    title: "Road Closure: East Bridge Approach Sealed — Strong Current Detected",
    summary:
      "Traffic police have sealed the East Bridge Approach following drone footage confirming 520 mm depth and dangerous cross-current. Heavy vehicles will be rerouted via Ring Road Sector 4. Closure expected for 3–5 hours pending water recession.",
    source: "Bayview Traffic Police",
    publishedAt: "1 hour ago",
    category: "Road Closure",
    relevance: "Recent",
    severity: "Warning",
    location: "East Bridge, East Zone",
    tags: ["road closure", "bridge", "traffic diversion", "current"],
    affectedRoutes: ["East Bridge Approach"],
    isLive: false,
  },
  {
    id: "N006",
    title: "CCTV Network Expanded — 12 New Flood Monitoring Cameras Added",
    summary:
      "Bayview Municipal Corporation has activated 12 new AI-powered CCTV cameras at previously unmonitored flood-prone intersections. The cameras feed directly into AquaRoute's live hazard detection system, reducing detection latency to under 90 seconds.",
    source: "Bayview Municipal Corporation",
    publishedAt: "2 hours ago",
    category: "Infrastructure",
    relevance: "Recent",
    severity: "Info",
    location: "Citywide",
    tags: ["CCTV", "AI monitoring", "infrastructure", "smart city"],
    affectedRoutes: [],
    isLive: false,
  },
  {
    id: "N007",
    title: "Old Mill Street Manhole Collapse — Emergency Repair Teams Deployed",
    summary:
      "A drainage manhole collapsed under floodwater pressure on Old Mill Street, creating a 1.5-metre pit submerged under 450 mm of water. Citizens are urged to treat all standing water areas as potentially hazardous. Repair estimated to take 6 hours.",
    source: "Bayview Public Works Department",
    publishedAt: "3 hours ago",
    category: "Infrastructure",
    relevance: "Recent",
    severity: "Warning",
    location: "Old Mill Street, Central Zone",
    tags: ["manhole collapse", "infrastructure failure", "hazard"],
    affectedRoutes: ["Old Mill Street"],
    isLive: false,
  },
  {
    id: "N008",
    title: "Bayview Port Temporarily Halts Operations Amid Storm Surge",
    summary:
      "Bayview Port Authority has halted vessel movements citing a 1.2-metre storm surge forecast to coincide with high tide at 18:30 IST. Dock Yard Road and Harbour Link Road may experience additional backflow flooding.",
    source: "Bayview Port Authority",
    publishedAt: "4 hours ago",
    category: "Weather",
    relevance: "Recent",
    severity: "Warning",
    location: "Port Area, South Zone",
    tags: ["storm surge", "port closure", "tidal flooding"],
    affectedRoutes: ["Dock Yard Road", "Harbour Link Road"],
    isLive: false,
  },
  {
    id: "N009",
    title: "30-Year Flood: Koliwada Lane Inundation Mirrors 1994 Mumbai Event",
    summary:
      "Hydrologists at the Indian Institute of Technology have noted that the current flooding pattern in Koliwada Lane resembles the catastrophic 1994 cyclonic event that left 14,000 displaced. Current depth of 500 mm with rising trend is a significant concern.",
    source: "IIT Bombay Hydrology Lab",
    publishedAt: "5 hours ago",
    category: "Flood",
    relevance: "Recent",
    severity: "Warning",
    location: "Koliwada Lane, Central Zone",
    tags: ["historical flooding", "IIT research", "climate", "extreme weather"],
    affectedRoutes: ["Koliwada Lane"],
    isLive: false,
  },
  {
    id: "N010",
    title: "Advisory: Pedestrians Warned Against Walking Through Floodwater",
    summary:
      "Health authorities warn that walking through stagnant floodwater exposes individuals to leptospirosis, cholera, and other waterborne diseases. Even shallow 100 mm water may conceal electrical hazards, open manholes, or deep pits. Citizens should use designated safe walkways only.",
    source: "Bayview Municipal Health Authority",
    publishedAt: "6 hours ago",
    category: "Advisory",
    relevance: "Recent",
    severity: "Watch",
    location: "Citywide",
    tags: ["health advisory", "leptospirosis", "pedestrian safety", "disease risk"],
    affectedRoutes: [],
    isLive: false,
  },
  {
    id: "N011",
    title: "2024 Review: Monsoon Season Claimed 43 Lives in Bayview Region",
    summary:
      "A year-end analysis by the State Disaster Management Authority revealed 43 lives were lost in the 2024 monsoon season across the Bayview region, with the majority of fatalities linked to vehicle submersion, manhole falls, and flash flood drowning. New AquaRoute app credited with preventing 170+ hazard exposures.",
    source: "State Disaster Management Authority",
    publishedAt: "Yesterday",
    category: "Flood",
    relevance: "Archival",
    severity: "Info",
    location: "Bayview Region",
    tags: ["annual review", "monsoon deaths", "disaster statistics", "2024"],
    affectedRoutes: [],
    isLive: false,
  },
  {
    id: "N012",
    title: "Geological Survey: Three New Landslide Zones Identified Near Eastern Hills",
    summary:
      "The Geological Survey of India's 2025 hazard mapping exercise identified three new high-risk landslide corridors near the Eastern creek sector following erosion analysis of satellite imagery. Hill cuttings along Creek Bypass have been flagged for urgent slope stabilisation works.",
    source: "Geological Survey of India (GSI)",
    publishedAt: "3 days ago",
    category: "Landslide",
    relevance: "Archival",
    severity: "Watch",
    location: "Eastern Hills, East Zone",
    tags: ["geological survey", "slope stability", "hazard mapping", "eastern hills"],
    affectedRoutes: ["Creek Bypass", "East Bridge Approach"],
    isLive: false,
  },
  {
    id: "N013",
    title: "Infrastructure: ₹480 Crore Drainage Upgrade Project Approved for Bayview",
    summary:
      "The Union Government has approved a ₹480 crore package to upgrade Bayview's storm-water drainage network, targeting 24 chronic flooding hotspots identified by AquaRoute sensor data. Work expected to begin January 2026 with completion by March 2027.",
    source: "Ministry of Jal Shakti",
    publishedAt: "1 week ago",
    category: "Infrastructure",
    relevance: "Archival",
    severity: "Info",
    location: "Citywide",
    tags: ["infrastructure", "drainage upgrade", "government funding", "smart city"],
    affectedRoutes: [],
    isLive: false,
  },
  {
    id: "N014",
    title: "Climate Study: Urban Flooding to Increase 35% by 2035 in Coastal Cities",
    summary:
      "A joint study by IIT Delhi and the World Resources Institute projects a 35% increase in urban flood frequency in Indian coastal cities by 2035, driven by sea-level rise and increasing impermeable surface area. Real-time routing systems like AquaRoute are highlighted as critical adaptive measures.",
    source: "IIT Delhi / World Resources Institute",
    publishedAt: "2 weeks ago",
    category: "Weather",
    relevance: "Archival",
    severity: "Info",
    location: "National",
    tags: ["climate change", "urban flooding", "sea level rise", "2035 forecast"],
    affectedRoutes: [],
    isLive: false,
  },
];

// ─── Fetch from GNews (real public API) ──────────────────────
// GNews offers a free tier for public news. We query for flood/disaster terms.
// If API key not configured, falls back to static feed.

async function fetchGNewsEvents(queries: string[]): Promise<NewsEvent[]> {
  const apiKey = typeof window !== "undefined"
    ? (window as any).__GNEWS_API_KEY__
    : undefined;

  if (!apiKey) return [];

  const results: NewsEvent[] = [];

  await Promise.all(
    queries.map(async (q, qi) => {
      try {
        const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(q)}&lang=en&country=in&max=3&apikey=${apiKey}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) return;
        const data = await res.json();
        (data.articles ?? []).forEach((a: any, i: number) => {
          results.push({
            id: `GNEWS-${qi}-${i}`,
            title: a.title || "No title",
            summary: a.description || a.content?.slice(0, 250) || "",
            source: a.source?.name || "News Source",
            url: a.url,
            publishedAt: a.publishedAt
              ? new Date(a.publishedAt).toLocaleString()
              : "Recently",
            category: categoriseByQuery(q),
            relevance: "Recent",
            severity: severityByQuery(q),
            tags: [q, "live-feed"],
            affectedRoutes: [],
            imageUrl: a.image,
            isLive: true,
          });
        });
      } catch {
        // silently swallow on network error
      }
    }),
  );

  return results;
}

function categoriseByQuery(q: string): NewsCategory {
  if (/landslide|mudslide|slope/i.test(q)) return "Landslide";
  if (/rescue|evacuate|stranded/i.test(q)) return "Rescue";
  if (/road closed|closure|block/i.test(q)) return "Road Closure";
  if (/weather|rainfall|cyclone|storm/i.test(q)) return "Weather";
  return "Flood";
}

function severityByQuery(q: string): NewsSeverity {
  if (/critical|extreme|red alert|severe/i.test(q)) return "Critical";
  if (/warning|danger|hazard/i.test(q)) return "Warning";
  if (/watch|advisory|caution/i.test(q)) return "Watch";
  return "Info";
}

// ─── Fetch from ReliefWeb (free UN humanitarian events API) ──

async function fetchReliefWebEvents(): Promise<NewsEvent[]> {
  try {
    const url =
      "https://api.reliefweb.int/v1/disasters?appname=aquaroute&profile=list&preset=latest&limit=5&filter[operator]=AND&filter[conditions][0][field]=country.iso3&filter[conditions][0][value][]=IND&filter[conditions][1][field]=type.code&filter[conditions][1][value][]=FL&filter[conditions][1][value][]=LS&fields[include][]=name&fields[include][]=date&fields[include][]=type&fields[include][]=status";
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const data = await res.json();
    const events: NewsEvent[] = (data.data ?? []).map((d: any, i: number) => ({
      id: `RW-${i}`,
      title: d.fields?.name || "Disaster Event",
      summary: `ReliefWeb: ${d.fields?.type?.[0]?.name ?? "Disaster"} event in India. Status: ${d.fields?.status ?? "ongoing"}.`,
      source: "OCHA ReliefWeb",
      url: `https://reliefweb.int/disaster/${d.id}`,
      publishedAt: d.fields?.date?.event
        ? new Date(d.fields.date.event).toLocaleDateString()
        : "Recent",
      category: (d.fields?.type?.[0]?.code === "LS" ? "Landslide" : "Flood") as NewsCategory,
      relevance: "Recent" as NewsRelevance,
      severity: "Warning" as NewsSeverity,
      tags: ["ReliefWeb", "UN", d.fields?.type?.[0]?.name ?? "disaster"],
      affectedRoutes: [],
      isLive: true,
    }));
    return events;
  } catch {
    return [];
  }
}

// ─── Main public API ──────────────────────────────────────────

const GNEWS_QUERIES = [
  "Mumbai flood rescue 2025",
  "Maharashtra landslide warning",
  "road closed flood India",
  "IMD red alert heavy rain",
  "flash flood disaster India",
];

export interface NewsFeedResult {
  events: NewsEvent[];
  lastFetched: Date;
  hasLiveData: boolean;
  error?: string;
}

let _cachedFeed: NewsFeedResult | null = null;
let _fetchingPromise: Promise<NewsFeedResult> | null = null;

export async function fetchDisasterNewsFeed(
  forceRefresh = false,
): Promise<NewsFeedResult> {
  if (!forceRefresh && _cachedFeed && Date.now() - _cachedFeed.lastFetched.getTime() < 180_000) {
    return _cachedFeed;
  }

  if (_fetchingPromise) return _fetchingPromise;

  _fetchingPromise = (async () => {
    let events: NewsEvent[] = [...STATIC_NEWS];
    let hasLiveData = false;
    let error: string | undefined;

    try {
      const [gnews, reliefweb] = await Promise.all([
        fetchGNewsEvents(GNEWS_QUERIES),
        fetchReliefWebEvents(),
      ]);

      const liveEvents = [...gnews, ...reliefweb];
      if (liveEvents.length > 0) {
        // Merge live at top, deduplicate by title
        const seen = new Set(events.map((e) => e.title.toLowerCase()));
        for (const le of liveEvents) {
          if (!seen.has(le.title.toLowerCase())) {
            events.unshift(le);
            seen.add(le.title.toLowerCase());
          }
        }
        hasLiveData = true;
      }
    } catch (e) {
      error = "Could not reach live news services. Showing cached alerts.";
    }

    const result: NewsFeedResult = {
      events,
      lastFetched: new Date(),
      hasLiveData,
      error,
    };

    _cachedFeed = result;
    _fetchingPromise = null;
    return result;
  })();

  return _fetchingPromise;
}

// ─── Filter helpers ───────────────────────────────────────────

export function filterNewsByCategory(
  events: NewsEvent[],
  category: NewsCategory | "All",
): NewsEvent[] {
  if (category === "All") return events;
  return events.filter((e) => e.category === category);
}

export function filterNewsByRoute(
  events: NewsEvent[],
  routeName: string,
): NewsEvent[] {
  const q = routeName.toLowerCase();
  return events.filter(
    (e) =>
      e.affectedRoutes?.some((r) => r.toLowerCase().includes(q)) ||
      e.title.toLowerCase().includes(q) ||
      e.summary.toLowerCase().includes(q),
  );
}

export function getBreakingNews(events: NewsEvent[]): NewsEvent[] {
  return events.filter((e) => e.relevance === "Breaking");
}

export const SEVERITY_COLOR: Record<NewsSeverity, string> = {
  Critical: "#ef4444",
  Warning: "#f97316",
  Watch: "#eab308",
  Info: "#3b82f6",
};

export const CATEGORY_EMOJI: Record<NewsCategory, string> = {
  Flood: "🌊",
  Landslide: "⛰️",
  Weather: "🌧️",
  Rescue: "🚒",
  "Road Closure": "🚧",
  Infrastructure: "🏗️",
  Advisory: "📋",
};
