import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { calculateRentalCostBreakdown, compareEquipmentCosts } from "../../shared/costEstimator.ts";
import { bodyAs, getTestApp } from "./testApp.ts";

describe("Extended Platform Capabilities: Cost, Weather, and AI Enhancements", () => {
  const app = getTestApp();

  it("calculates itemized rental breakdowns and compares multiple machines accurately", () => {
    const breakdown = calculateRentalCostBreakdown({
      name: "John Deere 5050D Tractor",
      category_slug: "land-preparation",
      price_per_hour: 600,
      price_per_day: 3600,
      duration_type: "days",
      duration_value: 2,
      fulfillment: "Delivery",
      distance_km: 20,
      include_operator: true,
      include_fuel: true,
      disclosed_additional_fee_inr: 250,
      participant_count: 2,
    });

    expect(breakdown.base_rental_inr).toBe(7200);
    expect(breakdown.multi_day_savings_inr).toBe(2400);
    expect(breakdown.delivery_charge_inr).toBe(550);
    expect(breakdown.transport_charge_inr).toBe(75);
    expect(breakdown.operator_charge_inr).toBe(1500);
    expect(breakdown.fuel_charge_inr).toBe(2240);
    expect(breakdown.disclosed_additional_fee_inr).toBe(250);
    expect(breakdown.total_estimated_inr).toBe(11815);
    expect(breakdown.per_participant_inr).toBe(5908);

    const compared = compareEquipmentCosts(
      [
        {
          id: 1,
          name: "Expensive Tractor",
          district: "Thanjavur",
          price_per_hour: 750,
          price_per_day: 4500,
          distance_km: 10,
        },
        {
          id: 2,
          name: "Value Tractor",
          district: "Thanjavur",
          price_per_hour: 500,
          price_per_day: 3000,
          distance_km: 5,
        },
      ],
      { duration_type: "hours", duration_value: 4, fulfillment: "Pickup" }
    );
    expect(compared[0].name).toBe("Value Tractor");
    expect(compared[0].breakdown.total_estimated_inr).toBe(2000);
  });

  it("returns graceful weather fallback, validates Open-Meteo schema, and handles upstream failures", async () => {
    const prev = process.env.DISABLE_EXTERNAL_WEATHER;
    process.env.DISABLE_EXTERNAL_WEATHER = "true";
    try {
      const offRes = await request(app).get("/api/weather?district=Thanjavur&date=2029-05-10");
      expect(offRes.status).toBe(200);
      const offBody = bodyAs<{ available: boolean; source: string; warnings: string[] }>(offRes);
      expect(offBody.available).toBe(false);
      expect(offBody.source).toBe("unavailable");
      expect(offBody.warnings).toEqual([]);
    } finally {
      process.env.DISABLE_EXTERNAL_WEATHER = prev;
    }

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          daily: {
            time: ["2029-06-11"],
            weather_code: [63],
            temperature_2m_max: [39],
            temperature_2m_min: [27],
            precipitation_sum: [12.4],
            precipitation_probability_max: [75],
            wind_speed_10m_max: [26],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    try {
      const liveRes = await request(app).get("/api/weather?district=Madurai&date=2029-06-11");
      expect(liveRes.status).toBe(200);
      const liveBody = bodyAs<{
        available: boolean;
        source: string;
        precipitation_probability_pct: number;
        warnings: string[];
      }>(liveRes);
      expect(liveBody.available).toBe(true);
      expect(liveBody.source).toBe("open-meteo");
      expect(liveBody.precipitation_probability_pct).toBe(75);
      expect(liveBody.warnings.length).toBeGreaterThanOrEqual(3);

      // Moderate shower code + empty daily window + invalid schema + upstream HTTP error + network failure
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            daily: {
              time: ["2029-06-12"],
              weather_code: [2],
              temperature_2m_max: [32],
              temperature_2m_min: [25],
              precipitation_sum: [1.2],
              precipitation_probability_max: [40],
              wind_speed_10m_max: [12],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
      const modRes = await request(app).get("/api/weather?district=Salem&date=2029-06-12");
      expect(modRes.status).toBe(200);
      expect(bodyAs<{ condition_label: string }>(modRes).condition_label).toBe("Partly cloudy");

      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ daily: { time: [] } }), { status: 200 })
      );
      const emptyWindow = await request(app).get("/api/weather?district=Erode&date=2029-06-13");
      expect(bodyAs<{ available: boolean }>(emptyWindow).available).toBe(false);

      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            daily: {
              time: ["2029-06-16"],
              temperature_2m_max: ["invalid-number"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
      const malformedSchema = await request(app).get("/api/weather?district=Erode&date=2029-06-16");
      expect(malformedSchema.status).toBe(200);
      expect(bodyAs<{ available: boolean; source: string }>(malformedSchema).available).toBe(false);

      fetchSpy.mockResolvedValueOnce(new Response("Bad gateway", { status: 502 }));
      const badUpstream = await request(app).get("/api/weather?district=Trichy&date=2029-06-14");
      expect(bodyAs<{ available: boolean }>(badUpstream).available).toBe(false);

      fetchSpy.mockRejectedValueOnce(new Error("ECONNRESET"));
      const netErr = await request(app).get("/api/weather?district=Coimbatore&date=2029-06-15");
      expect(bodyAs<{ source: string }>(netErr).source).toBe("unavailable");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("exposes AI confidence, missing info warnings, Activity Plan budget analysis + disclaimer, and Tamil/English voice acreage parsing", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "";
    try {
      const matchRes = await request(app).post("/api/ai/match").send({
        cropType: "Paddy",
        activity: "Harvesting",
        farmSizeAcres: 3,
        district: "Thanjavur",
      });
      expect(matchRes.status).toBe(200);
      const matchBody = bodyAs<{
        confidence_level: string;
        missing_info_warnings: string[];
        cost_comparison: unknown[];
        alternatives: unknown[];
      }>(matchRes);
      expect(["high", "medium", "low"]).toContain(matchBody.confidence_level);
      expect(matchBody.missing_info_warnings.length).toBeGreaterThan(0);
      expect(Array.isArray(matchBody.cost_comparison)).toBe(true);
      expect(Array.isArray(matchBody.alternatives)).toBe(true);

      const planRes = await request(app).post("/api/ai/activity-plan").send({
        cropType: "Paddy",
        activity: "Harvesting",
        farmSizeAcres: 4,
        district: "Thanjavur",
        plannedDate: "2028-10-12",
        budget: 2000,
      });
      expect(planRes.status).toBe(200);
      const planBody = bodyAs<{
        agronomy_disclaimer: string;
        budget_analysis: { fits_required_budget: boolean; status_label: string };
      }>(planRes);
      expect(planBody.agronomy_disclaimer).toMatch(/Advisory planning guidance only/i);
      expect(planBody.budget_analysis.fits_required_budget).toBe(false);

      const voiceTa = await request(app).post("/api/ai/voice").send({
        query: "இரண்டு ஏக்கர் நெல் அறுவடைக்கு இயந்திரம் வேண்டும்",
        language: "ta",
        district: "Thanjavur",
      });
      expect(voiceTa.status).toBe(200);
      const voiceTaBody = bodyAs<{ detected_acres: number; detected_crop: string }>(voiceTa);
      expect(voiceTaBody.detected_acres).toBe(2);
      expect(voiceTaBody.detected_crop).toBe("Paddy");

      const voiceEn = await request(app).post("/api/ai/voice").send({
        query: "Need a sprayer for 3.5 acres in Madurai",
        language: "en",
        district: "Thanjavur",
      });
      expect(voiceEn.status).toBe(200);
      const voiceEnBody = bodyAs<{ detected_acres: number; detected_district: string }>(voiceEn);
      expect(voiceEnBody.detected_acres).toBe(3.5);
      expect(voiceEnBody.detected_district).toBe("Madurai");
    } finally {
      process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
