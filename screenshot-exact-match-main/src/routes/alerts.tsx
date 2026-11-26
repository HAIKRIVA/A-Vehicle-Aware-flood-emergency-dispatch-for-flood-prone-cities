import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { MapPin, TrendingUp, TrendingDown, Minus, Share2, Route as RouteIcon, Map, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { FloodMap } from "@/components/map/FloodMap";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { ALERTS, ROADS, SEVERITY_VAR, type Severity } from "@/lib/data";
import { getGoogleMapsUrl } from "@/lib/map-settings";

export const Route = createFileRoute("/alerts")({
  head: () => ({
    meta: [
      { title: "Flood Alerts — AquaRoute" },
      { name: "description", content: "Critical, warning and watch flood alerts with recommended actions." },
      { property: "og:title", content: "Flood Alerts — AquaRoute" },
      { property: "og:description", content: "Live flood alert center for Bayview City." },
    ],
  }),
  component: Alerts,
});

const TABS: ("All" | Severity)[] = ["All", "Critical", "Warning", "Watch", "Resolved"];
const ORDER: Record<Severity, number> = { Critical: 0, Warning: 1, Watch: 2, Resolved: 3 };

function Alerts() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  const list = ALERTS.filter((a) => tab === "All" || a.severity === tab).sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  const [selId, setSelId] = useState(ALERTS[0].id);
  const sel = ALERTS.find((a) => a.id === selId)!;

  return (
    <div>
      <PageHeader title="Flood Alerts" subtitle="Most critical alerts appear first."><Updated text="1 minute ago" /></PageHeader>
      <div className="flex gap-1 overflow-x-auto border-b px-4 py-2 md:px-6" role="tablist">
        {TABS.map((t) => (
          <Button key={t} role="tab" aria-selected={tab === t} size="sm" variant={tab === t ? "default" : "ghost"} onClick={() => setTab(t)}>
            {t} <span className="font-mono text-xs opacity-70">{t === "All" ? ALERTS.length : ALERTS.filter((a) => a.severity === t).length}</span>
          </Button>
        ))}
      </div>
      <div className="grid gap-4 p-4 md:px-6 lg:grid-cols-[1fr_460px]">
        <div className="space-y-3">
          {list.map((a) => {
            const c = SEVERITY_VAR[a.severity];
            const Trend = a.trend === "Rising" ? TrendingUp : a.trend === "Falling" ? TrendingDown : Minus;
            return (
              <article key={a.id} onClick={() => setSelId(a.id)} className={`panel cursor-pointer p-4 ${selId === a.id ? "ring-2 ring-primary" : ""}`}
                style={{ borderLeft: `6px solid ${c}`, background: a.severity === "Critical" ? `color-mix(in oklab, ${c} 10%, var(--card))` : undefined }}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge color={c}>{a.severity}</StatusBadge>
                  <span className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-4" />{a.location}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">Updated {a.updated}</span>
                </div>
                <h2 className={`mt-2 font-semibold ${a.severity === "Critical" ? "text-xl" : "text-lg"}`}>{a.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  <span className="flex items-center gap-1"><Trend className="size-4" style={{ color: c }} /> Water {a.trend.toLowerCase()}</span>
                  <span>Duration: {a.duration}</span>
                  <span>{a.roads} roads affected</span>
                </div>
                <p className="mt-3 rounded bg-muted px-3 py-2 text-sm"><strong>Recommended:</strong> {a.action}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" asChild><Link to="/map"><Map /> View on Map</Link></Button>
                  <Button size="sm" variant="outline" asChild><Link to="/plan"><RouteIcon /> Get Safe Route</Link></Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href={getGoogleMapsUrl(a.pos[0], a.pos[1])} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5 text-primary" /> Google Maps
                    </a>
                  </Button>
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); toast("Alert link copied"); }}><Share2 /> Share Alert</Button>
                </div>
              </article>
            );
          })}
        </div>
        <div className="panel sticky top-20 h-[360px] overflow-hidden lg:h-[calc(100vh-14rem)]">
          <FloodMap roads={ROADS} center={sel.pos} zoom={15} markers={[{ id: sel.id, kind: "incident", pos: sel.pos, label: sel.title }]} selectedId={sel.id} />
        </div>
      </div>
    </div>
  );
}
