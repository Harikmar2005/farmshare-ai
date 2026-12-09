import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ensureTestSeeded } from "./testApp.ts";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => {
  return {
    Type: {
      OBJECT: "OBJECT",
      STRING: "STRING",
      ARRAY: "ARRAY",
      INTEGER: "INTEGER",
    },
    GoogleGenAI: class MockGoogleGenAI {
      models = {
        generateContent: mockGenerateContent,
      };
    },
  };
});

import { getActivityPlan, processFarmVoiceQuery, recommendEquipment } from "../../server/ai.ts";

describe("Gemini AI Integration, Schema Validation, and Fallback Resilience", () => {
  const prevKey = process.env.GEMINI_API_KEY;

  beforeAll(async () => {
    await ensureTestSeeded();
  });

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-gemini-integration-key-1234";
    mockGenerateContent.mockReset();
  });

  afterEach(() => {
    process.env.GEMINI_API_KEY = prevKey;
  });

  it("validates Gemini match JSON and filters out hallucinated equipment IDs", async () => {
    mockGenerateContent.mockImplementationOnce(({ contents }: { contents: string }) => {
      const match = contents.match(/"equipment_id":(\d+)/);
      const realId = match ? Number(match[1]) : 1;
      return Promise.resolve({
        text: JSON.stringify({
          summary: "Verified paddy machinery near Thanjavur with clear rates.",
          explanations: [
            {
              equipment_id: realId,
              reason: "Ideal match for 4 acres paddy harvesting in Thanjavur within budget.",
            },
            {
              equipment_id: 999999,
              reason: "Hallucinated machine ID that should be ignored safely.",
            },
          ],
        }),
      });
    });

    const result = await recommendEquipment({
      cropType: "Paddy",
      activity: "Harvesting",
      farmSizeAcres: 4,
      district: "Thanjavur",
      budget: 15000,
    });

    expect(result.ai_mode).toBe("gemini");
    expect(result.summary).toContain("Verified paddy machinery");
    expect(result.recommendations[0].reason).toContain("Ideal match for 4 acres");
    expect(result.recommendations.some((r) => r.equipment_id === 999999)).toBe(false);
  });

  it("falls back cleanly when Gemini returns invalid JSON or throws an error", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: "{invalid json" });

    const fallbackRes = await recommendEquipment({
      cropType: "Sugarcane",
      activity: "Land Preparation",
      farmSizeAcres: 3,
      district: "Erode",
    });

    expect(fallbackRes.ai_mode).toBe("fallback");
    expect(fallbackRes.recommendations.length).toBeGreaterThan(0);

    mockGenerateContent.mockRejectedValueOnce(new Error("Upstream 503 unavailable"));
    const errorFallback = await recommendEquipment({
      cropType: "Groundnut",
      activity: "Sowing",
      farmSizeAcres: 2,
      district: "Madurai",
    });
    expect(errorFallback.ai_mode).toBe("fallback");
    expect(errorFallback.recommendations.length).toBeGreaterThan(0);
  });

  it("enriches activity-plan and Tamil voice responses when Gemini succeeds and falls back on error", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "Complete primary tillage 7 days before puddling and level bunds to save 25% canal water.",
    });

    const plan = await getActivityPlan({
      cropType: "Paddy",
      activity: "Paddy field preparation",
      farmSizeAcres: 3,
      district: "Thanjavur",
    });
    expect(plan.ai_mode).toBe("gemini");
    expect(plan.advisory_note).toContain("primary tillage");

    mockGenerateContent.mockResolvedValueOnce({
      text: "தஞ்சாவூரில் நெல் அறுவடைக்கு அருகிலுள்ள கம்பைன் ஹார்வெஸ்டர் இயந்திரத்தை கீழே தேர்வு செய்யலாம்.",
    });

    const voice = await processFarmVoiceQuery({
      query: "தஞ்சாவூரில் நெல் அறுவடை இயந்திரம் வேண்டும்",
      language: "ta",
      district: "Thanjavur",
    });
    expect(voice.ai_mode).toBe("gemini");
    expect(voice.reply).toContain("தஞ்சாவூரில்");
  });

  it("falls back cleanly on timeout, empty Gemini response, and activity-plan/voice errors", async () => {
    vi.useFakeTimers();
    try {
      mockGenerateContent.mockImplementationOnce(
        () => new Promise(() => undefined) // never resolves -> triggers 10s withTimeout
      );

      const pendingMatch = recommendEquipment({
        cropType: "Paddy",
        activity: "Irrigation",
        farmSizeAcres: 2,
        district: "Thanjavur",
      });
      await vi.advanceTimersByTimeAsync(10_500);
      const timedOutMatch = await pendingMatch;
      expect(timedOutMatch.ai_mode).toBe("fallback");
      expect(timedOutMatch.recommendations.length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }

    mockGenerateContent.mockResolvedValueOnce({ text: "" });
    const emptyPlan = await getActivityPlan({
      cropType: "Paddy",
      activity: "Harvesting",
      farmSizeAcres: 2,
      district: "Madurai",
    });
    expect(emptyPlan.ai_mode).toBe("fallback");

    mockGenerateContent.mockRejectedValueOnce(new Error("Voice upstream error"));
    const errorVoice = await processFarmVoiceQuery({
      query: "Need harvester in Madurai",
      language: "en",
      district: "Madurai",
    });
    expect(errorVoice.ai_mode).toBe("fallback");
    expect(errorVoice.reply).toBeTruthy();
  });
});
