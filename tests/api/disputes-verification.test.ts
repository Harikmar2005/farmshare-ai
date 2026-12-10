import request from "supertest";
import { describe, expect, it } from "vitest";

import { bodyAs, db, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

describe("Equipment Verification, Booking Disputes, Payment Sandbox, and Audit Logs", () => {
  const app = getTestApp();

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
    const acceptRes = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "Accepted" });
    expect(acceptRes.status).toBe(200);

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

    // Audit log reflects booking status transition & rejects non-admin and invalid query limits
    const adminAudit = await request(app)
      .get("/api/admin/audit-logs?limit=20")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminAudit.status).toBe(200);
    const auditLogs = bodyAs<{
      audit_logs: Array<{ action: string; entity_id: number | null }>;
    }>(adminAudit).audit_logs;
    expect(
      auditLogs.some((l) => l.action === "BOOKING_STATUS_UPDATED" && l.entity_id === bookingId)
    ).toBe(true);

    const invalidLimitAudit = await request(app)
      .get("/api/admin/audit-logs?limit=not-a-number")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(invalidLimitAudit.status).toBe(400);

    const farmerAudit = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerAudit.status).toBe(403);
  });
});
