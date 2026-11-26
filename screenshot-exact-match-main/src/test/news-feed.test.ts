import { describe, expect, it } from "vitest";
import {
  fetchDisasterNewsFeed,
  filterNewsByCategory,
  filterNewsByRoute,
  getBreakingNews,
  type NewsEvent,
} from "@/lib/news-feed";

describe("Disaster News Feed", () => {
  it("fetches static and archival disaster news items reliably", async () => {
    const feed = await fetchDisasterNewsFeed();
    expect(feed.events.length).toBeGreaterThanOrEqual(10);
    expect(feed.lastFetched).toBeInstanceOf(Date);
  });

  it("filters disaster news by category properly", async () => {
    const feed = await fetchDisasterNewsFeed();
    const floods = filterNewsByCategory(feed.events, "Flood");
    const landslides = filterNewsByCategory(feed.events, "Landslide");
    const weather = filterNewsByCategory(feed.events, "Weather");

    expect(floods.every((e) => e.category === "Flood")).toBe(true);
    expect(landslides.every((e) => e.category === "Landslide")).toBe(true);
    expect(weather.every((e) => e.category === "Weather")).toBe(true);
    expect(landslides.length).toBeGreaterThan(0);
  });

  it("isolates breaking alerts from regular news", async () => {
    const feed = await fetchDisasterNewsFeed();
    const breaking = getBreakingNews(feed.events);

    expect(breaking.length).toBeGreaterThan(0);
    expect(breaking.every((e) => e.relevance === "Breaking")).toBe(true);
  });

  it("filters news specifically matching a route name", async () => {
    const feed = await fetchDisasterNewsFeed();
    const marineDriveNews = filterNewsByRoute(feed.events, "Marine Drive");

    expect(marineDriveNews.length).toBeGreaterThan(0);
    expect(
      marineDriveNews.some(
        (e) =>
          e.affectedRoutes?.some((r) => r.includes("Marine Drive")) ||
          e.title.includes("Marine Drive"),
      ),
    ).toBe(true);
  });
});
