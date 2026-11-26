import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import {
  Newspaper,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  Filter,
  Radio,
  Wifi,
  WifiOff,
  Route as RouteIcon,
  Map,
  Clock,
  Tag,
  ChevronRight,
  Siren,
  Mountain,
  CloudRain,
  Construction,
  ClipboardList,
  Truck,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import {
  fetchDisasterNewsFeed,
  filterNewsByCategory,
  getBreakingNews,
  SEVERITY_COLOR,
  CATEGORY_EMOJI,
  type NewsEvent,
  type NewsCategory,
  type NewsSeverity,
} from "@/lib/news-feed";

export const Route = createFileRoute("/news")({
  head: () => ({
    meta: [
      { title: "Disaster News Feed — AquaRoute" },
      {
        name: "description",
        content:
          "Live and archival weather, flood, and landslide news relevant to your route — AquaRoute.",
      },
      { property: "og:title", content: "Disaster News Feed — AquaRoute" },
    ],
  }),
  component: NewsFeed,
});

const CATEGORY_TABS: Array<NewsCategory | "All"> = [
  "All",
  "Flood",
  "Landslide",
  "Weather",
  "Rescue",
  "Road Closure",
  "Infrastructure",
  "Advisory",
];

const CATEGORY_ICON: Record<NewsCategory | "All", React.ComponentType<{ className?: string }>> = {
  All: Newspaper,
  Flood: CloudRain,
  Landslide: Mountain,
  Weather: CloudRain,
  Rescue: Siren,
  "Road Closure": Construction,
  Infrastructure: Truck,
  Advisory: ClipboardList,
};

function SeverityBadge({ severity }: { severity: NewsSeverity }) {
  const color = SEVERITY_COLOR[severity];
  return (
    <StatusBadge color={color}>{severity}</StatusBadge>
  );
}

function RelevancePill({ relevance }: { relevance: NewsEvent["relevance"] }) {
  if (relevance === "Breaking") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-2 py-0.5 text-xs font-bold text-danger">
        <span className="size-1.5 animate-ping rounded-full bg-danger" />
        BREAKING
      </span>
    );
  }
  if (relevance === "Recent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
        <Radio className="size-3" /> Recent
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      <Clock className="size-3" /> Archive
    </span>
  );
}

function NewsCard({ event, expanded, onToggle }: {
  event: NewsEvent;
  expanded: boolean;
  onToggle: () => void;
}) {
  const severityColor = SEVERITY_COLOR[event.severity];

  return (
    <article
      className="panel cursor-pointer overflow-hidden transition-shadow hover:shadow-md"
      style={{ borderLeft: `4px solid ${severityColor}` }}
      onClick={onToggle}
    >
      <div className="p-4">
        {/* Top row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg leading-none">
            {CATEGORY_EMOJI[event.category]}
          </span>
          <SeverityBadge severity={event.severity} />
          <RelevancePill relevance={event.relevance} />
          {event.isLive && (
            <span className="ml-auto inline-flex items-center gap-1 rounded bg-safe/15 px-1.5 py-0.5 text-[10px] font-bold text-safe">
              <Wifi className="size-3" /> LIVE FEED
            </span>
          )}
          <span className="ml-auto font-mono text-xs text-muted-foreground flex items-center gap-1">
            <Clock className="size-3" /> {event.publishedAt}
          </span>
        </div>

        {/* Title */}
        <h2 className="mt-2 text-sm font-bold leading-snug sm:text-base">
          {event.title}
        </h2>

        {/* Source & location */}
        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="font-medium">{event.source}</span>
          {event.location && (
            <>
              <span className="text-border">·</span>
              <span>{event.location}</span>
            </>
          )}
        </div>

        {/* Summary — collapsed/expanded */}
        <p
          className={`mt-2 text-sm text-muted-foreground leading-relaxed ${
            expanded ? "" : "line-clamp-2"
          }`}
        >
          {event.summary}
        </p>

        {/* Expanded details */}
        {expanded && (
          <div className="mt-3 space-y-3">
            {/* Affected routes */}
            {event.affectedRoutes && event.affectedRoutes.length > 0 && (
              <div className="rounded-lg border border-risk/30 bg-risk/10 p-3">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-risk">
                  <AlertTriangle className="size-3.5" />
                  Affected Routes
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {event.affectedRoutes.map((r) => (
                    <Link
                      key={r}
                      to="/plan"
                      search={{ to: r }}
                      className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <RouteIcon className="size-3" /> {r}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Tags */}
            {event.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag className="size-3 text-muted-foreground" />
                {event.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-1">
              {event.url && (
                <Button size="sm" variant="outline" asChild>
                  <a
                    href={event.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink className="size-3.5 text-primary" /> Read
                    Full Article
                  </a>
                </Button>
              )}
              <Button size="sm" variant="outline" asChild>
                <Link to="/map" onClick={(e) => e.stopPropagation()}>
                  <Map className="size-3.5" /> View on Map
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link
                  to="/plan"
                  onClick={(e) => e.stopPropagation()}
                >
                  <RouteIcon className="size-3.5" /> Plan Safe Route
                </Link>
              </Button>
            </div>
          </div>
        )}

        {/* Expand / collapse hint */}
        <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <ChevronRight
            className={`size-3.5 transition-transform ${expanded ? "rotate-90" : ""}`}
          />
          {expanded ? "Collapse" : "Expand for details & actions"}
        </div>
      </div>
    </article>
  );
}

function StatPill({
  label,
  value,
  color,
}: {
  label: string;
  value: number | string;
  color: string;
}) {
  return (
    <div className="px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className={`mt-0.5 font-mono text-xl font-bold ${color}`}>
        {value}
      </div>
    </div>
  );
}

export default function NewsFeed() {
  const [events, setEvents] = useState<NewsEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLive, setHasLive] = useState(false);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);
  const [category, setCategory] = useState<NewsCategory | "All">("All");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showBreakingOnly, setShowBreakingOnly] = useState(false);
  const [fetchError, setFetchError] = useState<string | undefined>();

  async function loadFeed(forceRefresh = false) {
    setLoading(true);
    try {
      const result = await fetchDisasterNewsFeed(forceRefresh);
      setEvents(result.events);
      setHasLive(result.hasLiveData);
      setLastFetched(result.lastFetched);
      setFetchError(result.error);
      if (forceRefresh) {
        toast.success("News feed refreshed");
      }
    } catch {
      setFetchError("Failed to load news feed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed();
    // Auto-refresh every 3 minutes
    const interval = setInterval(() => loadFeed(), 180_000);
    return () => clearInterval(interval);
  }, []);

  const filtered = useMemo(() => {
    let list = filterNewsByCategory(events, category);
    if (showBreakingOnly) list = getBreakingNews(list);
    return list;
  }, [events, category, showBreakingOnly]);

  const breaking = useMemo(() => getBreakingNews(events), [events]);
  const criticalCount = events.filter((e) => e.severity === "Critical").length;
  const landslideCount = events.filter((e) => e.category === "Landslide").length;
  const archiveCount = events.filter((e) => e.relevance === "Archival").length;

  const updatedText = lastFetched
    ? `${Math.round((Date.now() - lastFetched.getTime()) / 1000)} seconds ago`
    : "Loading…";

  return (
    <div>
      <PageHeader
        title="Disaster News Feed"
        subtitle="Live and archival weather, flood & landslide intelligence for your routes."
      >
        <div className="flex items-center gap-2">
          {hasLive ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-safe">
              <Wifi className="size-3.5" /> Live Feed Connected
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <WifiOff className="size-3.5" /> Curated Intelligence
            </span>
          )}
          <Updated text={updatedText} />
          <Button
            size="sm"
            variant="outline"
            onClick={() => loadFeed(true)}
            disabled={loading}
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      {/* Stats Strip */}
      <div className="border-b bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px md:grid-cols-4">
          <StatPill label="Breaking alerts" value={breaking.length} color="text-danger" />
          <StatPill label="Critical severity" value={criticalCount} color="text-risk" />
          <StatPill label="Landslide events" value={landslideCount} color="text-caution" />
          <StatPill label="Archival reports" value={archiveCount} color="text-muted-foreground" />
        </div>
      </div>

      {/* Breaking Alert Banner */}
      {breaking.length > 0 && !loading && (
        <div className="border-b border-danger/40 bg-danger/10 px-4 py-3">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-wrap items-center gap-2">
              <Siren className="size-4 text-danger animate-pulse shrink-0" />
              <span className="text-sm font-bold text-danger">
                {breaking.length} Breaking Alert{breaking.length > 1 ? "s" : ""}:
              </span>
              <span className="text-sm text-danger/90 line-clamp-1">
                {breaking[0].title}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto text-xs text-danger hover:bg-danger/10"
                onClick={() => {
                  setShowBreakingOnly(true);
                  setCategory("All");
                }}
              >
                View all breaking <ChevronRight className="size-3" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {fetchError && (
        <div className="border-b border-caution/30 bg-caution/10 px-4 py-2">
          <div className="mx-auto max-w-6xl flex items-center gap-2 text-xs text-caution">
            <Info className="size-3.5" /> {fetchError}
          </div>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b px-4 py-2 scrollbar-none" role="tablist">
        {CATEGORY_TABS.map((cat) => {
          const Icon = CATEGORY_ICON[cat];
          const count =
            cat === "All"
              ? events.length
              : events.filter((e) => e.category === cat).length;
          return (
            <Button
              key={cat}
              role="tab"
              aria-selected={category === cat && !showBreakingOnly}
              size="sm"
              variant={category === cat && !showBreakingOnly ? "default" : "ghost"}
              className="shrink-0 gap-1.5"
              onClick={() => {
                setCategory(cat);
                setShowBreakingOnly(false);
              }}
            >
              <Icon className="size-3.5" />
              {cat}
              <span className="font-mono text-xs opacity-70">{count}</span>
            </Button>
          );
        })}

        {/* Breaking filter pill */}
        <Button
          size="sm"
          variant={showBreakingOnly ? "default" : "outline"}
          className={`ml-auto shrink-0 gap-1.5 ${showBreakingOnly ? "bg-danger text-white hover:bg-danger/90" : "border-danger/40 text-danger"}`}
          onClick={() => {
            setShowBreakingOnly((v) => !v);
            if (!showBreakingOnly) setCategory("All");
          }}
        >
          <span className="size-1.5 rounded-full bg-current animate-ping" />
          Breaking Only
        </Button>
      </div>

      {/* News List */}
      <div className="mx-auto max-w-4xl space-y-3 px-4 py-5 md:px-6">
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="panel h-28 animate-pulse bg-muted/40"
                style={{ borderLeft: "4px solid var(--border)" }}
              />
            ))}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="py-16 text-center text-muted-foreground">
            <Newspaper className="mx-auto mb-3 size-12 opacity-30" />
            <p className="font-semibold">No news events match this filter.</p>
            <p className="mt-1 text-sm">Try selecting "All" or refreshing the feed.</p>
          </div>
        )}

        {!loading &&
          filtered.map((event) => (
            <NewsCard
              key={event.id}
              event={event}
              expanded={expandedId === event.id}
              onToggle={() =>
                setExpandedId((id) => (id === event.id ? null : event.id))
              }
            />
          ))}

        {!loading && filtered.length > 0 && (
          <div className="pt-4 text-center text-xs text-muted-foreground">
            Showing {filtered.length} of {events.length} total events.{" "}
            {!hasLive && (
              <span>
                Live integration available with GNews API key.{" "}
                <a
                  href="https://gnews.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  Learn more
                </a>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
