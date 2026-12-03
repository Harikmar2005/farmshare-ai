import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { getTestApp } from "./testApp.ts";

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

    expect(res.status).toBe(200);
    expect(res.body.ai_mode).toBe("fallback");
    expect(res.body.recommendations.length).toBeGreaterThan(0);

    const top = res.body.recommendations[0];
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
    expect(res.status).toBe(200);
    expect(res.body.sequence.length).toBe(3);
    expect(res.body.estimated_required_budget).toBeGreaterThan(0);
    expect(res.body.estimated_full_budget).toBeGreaterThanOrEqual(
      res.body.estimated_required_budget
    );
  });

  it("processes Tamil and English voice queries with district detection and booking steps", async () => {
    const taRes = await request(app).post("/api/ai/voice").send({
      query: "தஞ்சாவூரில் நெல் அறுவடைக்கு இயந்திரம் வேண்டும்",
      language: "ta",
      district: "Madurai",
    });
    expect(taRes.status).toBe(200);
    expect(taRes.body.language).toBe("ta");
    expect(taRes.body.detected_district).toBe("Thanjavur");
    expect(taRes.body.booking_steps).toHaveLength(3);
    expect(taRes.body.equipment.length).toBeGreaterThan(0);

    const enRes = await request(app).post("/api/ai/voice").send({
      query: "Recommend solar water pumps near Coimbatore",
      language: "en",
      district: "Thanjavur",
    });
    expect(enRes.status).toBe(200);
    expect(enRes.body.language).toBe("en");
    expect(enRes.body.detected_district).toBe("Coimbatore");
    expect(
      enRes.body.equipment.some((e: { name: string }) => e.name.toLowerCase().includes("pump"))
    ).toBe(true);

    process.env.GEMINI_API_KEY = prevKey;
  });
});
