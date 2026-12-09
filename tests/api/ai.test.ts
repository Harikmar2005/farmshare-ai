import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { bodyAs, getTestApp } from "./testApp.ts";

interface MatchBody {
  ai_mode: string;
  recommendations: Array<{
    match_score: number;
    score_breakdown: {
      activity: number;
      crop: number;
      specs_fit: number;
      distance: number;
      availability: number;
      budget: number;
      condition_rating: number;
    };
  }>;
}

interface ActivityPlanBody {
  sequence: unknown[];
  estimated_required_budget: number;
  estimated_full_budget: number;
}

interface VoiceBody {
  language: string;
  detected_district: string;
  booking_steps: unknown[];
  equipment: Array<{ name: string }>;
}

describe("AI Equipment Matching, Activity Planner, and Tamil Voice Assistant", () => {
  const app = getTestApp();
  const prevKey = process.env.GEMINI_API_KEY;

  beforeAll(() => {
    // Force deterministic fallback mode in unit/API tests so behavior is fast and network-independent
    process.env.GEMINI_API_KEY = "";
  });

  it("returns explainable 7-factor score_breakdown for AI equipment matching", async () => {
    const res = await request(app).post("/api/ai/match").send({
      cropType: "Paddy",
      activity: "Harvesting",
      requiredEquipment: "Combine",
      farmSizeAcres: 4,
      district: "Thanjavur",
      requiredDate: "2027-06-15",
      budget: 15000,
    });

    const body = bodyAs<MatchBody>(res);
    expect(res.status).toBe(200);
    expect(body.ai_mode).toBe("fallback");
    expect(body.recommendations.length).toBeGreaterThan(0);

    const top = body.recommendations[0];
    expect(top.match_score).toBeGreaterThanOrEqual(50);
    expect(top.score_breakdown).toBeDefined();
    expect(top.score_breakdown.activity).toBeLessThanOrEqual(25);
    expect(top.score_breakdown.crop).toBeLessThanOrEqual(20);
    expect(top.score_breakdown.specs_fit).toBeLessThanOrEqual(15);
    expect(top.score_breakdown.distance).toBeLessThanOrEqual(15);
    expect(top.score_breakdown.availability).toBeLessThanOrEqual(10);
    expect(top.score_breakdown.budget).toBeLessThanOrEqual(10);
    expect(top.score_breakdown.condition_rating).toBeLessThanOrEqual(5);

    const sum =
      top.score_breakdown.activity +
      top.score_breakdown.crop +
      top.score_breakdown.specs_fit +
      top.score_breakdown.distance +
      top.score_breakdown.availability +
      top.score_breakdown.budget +
      top.score_breakdown.condition_rating;
    expect(top.match_score).toBe(Math.min(99, Math.max(15, sum)));
  });

  it("validates AI payloads and rejects invalid dates or empty voice queries", async () => {
    const badMatch = await request(app).post("/api/ai/match").send({
      requiredDate: "not-a-date",
    });
    expect(badMatch.status).toBe(400);

    const badVoice = await request(app).post("/api/ai/voice").send({
      query: "   ",
      language: "ta",
    });
    expect(badVoice.status).toBe(400);
  });

  it("generates a multi-stage agronomy activity plan with real local matches", async () => {
    const res = await request(app).post("/api/ai/activity-plan").send({
      cropType: "Paddy",
      activity: "Paddy field preparation",
      farmSizeAcres: 3.5,
      district: "Thanjavur",
    });
    const body = bodyAs<ActivityPlanBody>(res);
    expect(res.status).toBe(200);
    expect(body.sequence.length).toBe(3);
    expect(body.estimated_required_budget).toBeGreaterThan(0);
    expect(body.estimated_full_budget).toBeGreaterThanOrEqual(body.estimated_required_budget);
  });

  it("processes Tamil and English voice queries with district detection and booking steps", async () => {
    const taRes = await request(app).post("/api/ai/voice").send({
      query: "தஞ்சாவூரில் நெல் அறுவடைக்கு இயந்திரம் வேண்டும்",
      language: "ta",
      district: "Madurai",
    });
    const taBody = bodyAs<VoiceBody>(taRes);
    expect(taRes.status).toBe(200);
    expect(taBody.language).toBe("ta");
    expect(taBody.detected_district).toBe("Thanjavur");
    expect(taBody.booking_steps).toHaveLength(3);
    expect(taBody.equipment.length).toBeGreaterThan(0);

    const enRes = await request(app).post("/api/ai/voice").send({
      query: "Recommend solar water pumps near Coimbatore",
      language: "en",
      district: "Thanjavur",
    });
    const enBody = bodyAs<VoiceBody>(enRes);
    expect(enRes.status).toBe(200);
    expect(enBody.language).toBe("en");
    expect(enBody.detected_district).toBe("Coimbatore");
    expect(enBody.equipment.some((e) => e.name.toLowerCase().includes("pump"))).toBe(true);

    process.env.GEMINI_API_KEY = prevKey;
  });
});
