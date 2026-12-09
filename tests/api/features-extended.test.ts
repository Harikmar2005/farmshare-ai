import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { calculateRentalCostBreakdown, compareEquipmentCosts } from "../../shared/costEstimator.ts";
import { bodyAs, db, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

describe("Extended Platform Capabilities: Cost, Weather, Disputes, Doc Verification, Sandbox & AI Enhancements", () => {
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

  it("returns graceful weather fallback when DISABLE_EXTERNAL_WEATHER=true and parses Open-Meteo success", async () => {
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

      // Moderate shower code + empty daily window + upstream HTTP error + network failure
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

  it("supports booking disputes (Accepted/Completed only), admin resolution, doc verification, audit RBAC, and gated payment sandbox", async () => {
    const farmerToken = getDemoUserToken("farmer", 0);
    const ownerToken = getDemoUserToken("owner", 0);
    const adminToken = getDemoUserToken("admin", 0);
    const ownerId = getDemoUserId("owner", 0);

    const equip = db
      .prepare("SELECT id FROM equipment WHERE owner_id = ? AND status = 'active' LIMIT 1")
      .get(ownerId) as { id: number };

    // 1. Owner submits RC doc reference -> Pending; Admin verifies -> Verified
    const docSubmit = await request(app)
      .patch(`/api/equipment/${equip.id}/verification`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ doc_reference: "TN-49-AG-8821" });
    expect(docSubmit.status).toBe(200);
    expect(bodyAs<{ doc_verification_status: string }>(docSubmit).doc_verification_status).toBe(
      "pending"
    );

    const docVerify = await request(app)
      .patch(`/api/admin/equipment/${equip.id}/verification`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "verified" });
    expect(docVerify.status).toBe(200);
    expect(bodyAs<{ doc_verification_status: string }>(docVerify).doc_verification_status).toBe(
      "verified"
    );

    // 2. Create and accept a booking, then test payment sandbox gate + booking dispute workflow
    const bookingDate = "2028-12-03";
    const createRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        equipment_id: equip.id,
        booking_date: bookingDate,
        duration_type: "hours",
        duration_value: 3,
        fulfillment: "Pickup",
      });
    expect(createRes.status).toBe(201);
    const bookingId = bodyAs<{ id: number }>(createRes).id;

    // Cannot file dispute while Pending
    const pendingDispute = await request(app)
      .post(`/api/bookings/${bookingId}/disputes`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        category: "Equipment condition",
        description: "Trying to file while still pending.",
      });
    expect(pendingDispute.status).toBe(409);

    // Payment sandbox returns 403 when disabled
    const prevSandbox = process.env.ENABLE_PAYMENT_SANDBOX;
    process.env.ENABLE_PAYMENT_SANDBOX = "false";
    try {
      const disabledSandbox = await request(app)
        .post(`/api/bookings/${bookingId}/payment-sandbox`)
        .set("Authorization", `Bearer ${farmerToken}`)
        .send({ method: "UPI_SANDBOX" });
      expect(disabledSandbox.status).toBe(403);
      expect(bodyAs<{ code: string }>(disabledSandbox).code).toBe("PAYMENT_SANDBOX_DISABLED");
    } finally {
      process.env.ENABLE_PAYMENT_SANDBOX = prevSandbox;
    }

    // Owner accepts booking -> sandbox works when enabled & farmer can raise dispute
    await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "Accepted" });

    process.env.ENABLE_PAYMENT_SANDBOX = "true";
    try {
      const enabledSandbox = await request(app)
        .post(`/api/bookings/${bookingId}/payment-sandbox`)
        .set("Authorization", `Bearer ${farmerToken}`)
        .send({ method: "UPI_SANDBOX" });
      expect(enabledSandbox.status).toBe(200);
      const sandboxBody = bodyAs<{ is_simulated: boolean; payment_sandbox_ref: string }>(
        enabledSandbox
      );
      expect(sandboxBody.is_simulated).toBe(true);
      expect(sandboxBody.is_simulated).toBe(true);
      expect(sandboxBody.payment_sandbox_ref).toMatch(/^SANDBOX-UPI-/);

      const codSandbox = await request(app)
        .post(`/api/bookings/${bookingId}/payment-sandbox`)
        .set("Authorization", `Bearer ${farmerToken}`)
        .send({ method: "CASH_ON_DELIVERY" });
      expect(codSandbox.status).toBe(200);
      expect(bodyAs<{ payment_sandbox_ref: string }>(codSandbox).payment_sandbox_ref).toMatch(
        /^SANDBOX-COD-/
      );

      // Other user blocked from initiating payment sandbox -> 403
      const otherSandbox = await request(app)
        .post(`/api/bookings/${bookingId}/payment-sandbox`)
        .set("Authorization", `Bearer ${getDemoUserToken("farmer", 1)}`)
        .send({ method: "UPI_SANDBOX" });
      expect(otherSandbox.status).toBe(403);
    } finally {
      process.env.ENABLE_PAYMENT_SANDBOX = prevSandbox;
    }

    const raiseRes = await request(app)
      .post(`/api/bookings/${bookingId}/disputes`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        category: "Billing / pricing mismatch",
        description: "Fuel allowance charge differed from pickup understanding.",
      });
    expect(raiseRes.status).toBe(201);
    const disputeId = bodyAs<{ dispute: { id: number; status: string } }>(raiseRes).dispute.id;

    // Duplicate open dispute blocked -> 409; outsider blocked -> 403
    const dupDispute = await request(app)
      .post(`/api/bookings/${bookingId}/disputes`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        category: "Other",
        description: "Duplicate attempt on open ticket.",
      });
    expect(dupDispute.status).toBe(409);

    const outsiderDispute = await request(app)
      .post(`/api/bookings/${bookingId}/disputes`)
      .set("Authorization", `Bearer ${getDemoUserToken("farmer", 2)}`)
      .send({
        category: "Other",
        description: "Unrelated farmer filing dispute.",
      });
    expect(outsiderDispute.status).toBe(403);

    // Farmer sees own disputes list
    const farmerDisputes = await request(app)
      .get("/api/disputes")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerDisputes.status).toBe(200);
    expect(
      bodyAs<{ disputes: Array<{ id: number }> }>(farmerDisputes).disputes.some(
        (d) => d.id === disputeId
      )
    ).toBe(true);

    // Admin resolves dispute; invalid dispute ID returns 404
    const resolveRes = await request(app)
      .patch(`/api/admin/disputes/${disputeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        status: "resolved",
        resolution_note: "Confirmed pickup rate; no extra charge owed.",
      });
    expect(resolveRes.status).toBe(200);

    const missingDispute = await request(app)
      .patch("/api/admin/disputes/999999")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "dismissed", resolution_note: "Missing ID test." });
    expect(missingDispute.status).toBe(404);

    // Non-admin blocked from audit logs
    const farmerAudit = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerAudit.status).toBe(403);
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
