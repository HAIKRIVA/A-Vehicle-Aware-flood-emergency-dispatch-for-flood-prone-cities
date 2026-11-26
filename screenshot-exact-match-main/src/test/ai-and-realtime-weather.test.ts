import { describe, it, expect, beforeEach } from "vitest";
import {
  getAiApiKey,
  getAiModel,
  setAiApiKey,
  setAiModel,
  AVAILABLE_AI_MODELS,
  callAiCompletion,
} from "@/lib/ai-service";
import {
  fetchLiveWeatherTelemetry,
  fetchActiveStorms,
} from "@/lib/realtime-weather-service";

describe("Nemotron 3 Ultra AI & Realtime Weather Service", () => {
  const memoryStore: Record<string, string> = {};

  beforeEach(() => {
    // Provide safe mock localStorage for vitest
    globalThis.localStorage = {
      getItem: (key: string) => memoryStore[key] ?? null,
      setItem: (key: string, value: string) => {
        memoryStore[key] = value;
      },
      removeItem: (key: string) => {
        delete memoryStore[key];
      },
      clear: () => {
        Object.keys(memoryStore).forEach((k) => delete memoryStore[k]);
      },
      key: (i: number) => Object.keys(memoryStore)[i] ?? null,
      length: Object.keys(memoryStore).length,
    } as any;
  });

  it("provides Nemotron 3 Ultra as the active model", () => {
    const model = getAiModel();
    expect(model).toContain("nemotron");

    const nemotronOption = AVAILABLE_AI_MODELS.find((m) =>
      m.id.includes("nemotron-3-ultra"),
    );
    expect(nemotronOption).toBeDefined();
    expect(nemotronOption?.name).toContain("Nemotron 3 Ultra");
  });

  it("stores and retrieves custom OpenRouter keys", () => {
    const testKey = "sk-or-v1-testkey1234567890";
    setAiApiKey(testKey);
    expect(getAiApiKey()).toBe(testKey);
  });

  it("produces intelligent local fallback advisory if network is offline", async () => {
    const result = await callAiCompletion("Give me report for hospital road");
    expect(result).toBeDefined();
    expect(result.length).toBeGreaterThan(20);
    expect(result).toContain("ADVISORY");
  });

  it("fetches realtime meteorological weather telemetry", async () => {
    const telemetry = await fetchLiveWeatherTelemetry(19.076, 72.8777);
    expect(telemetry).toBeDefined();
    expect(typeof telemetry.temperature).toBe("number");
    expect(typeof telemetry.humidity).toBe("number");
    expect(typeof telemetry.windSpeed).toBe("number");
    expect(telemetry.windCompass).toBeDefined();
    expect(telemetry.floodRiskLevel).toBeDefined();
  });

  it("fetches active cyclones and tropical storms", async () => {
    const storms = await fetchActiveStorms();
    expect(Array.isArray(storms)).toBe(true);
    expect(storms.length).toBeGreaterThan(0);
    const first = storms[0];
    expect(first.name).toBeDefined();
    expect(first.category).toBeDefined();
    expect(Array.isArray(first.coordinates)).toBe(true);
  });
});
