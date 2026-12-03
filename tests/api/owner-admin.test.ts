import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { getTestApp, getDemoUserId } from "./testApp.ts";

describe("Owner Overview, Admin Governance, and Notifications", () => {
  const app = getTestApp();
  let adminToken = "";
  let adminId = 0;
  let farmerToken = "";
  let ownerToken = "";

  beforeAll(async () => {
    adminId = getDemoUserId("admin", 0);
    const [aRes, fRes, oRes] = await Promise.all([
      request(app).post("/api/auth/demo-login").send({ userId: adminId }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("farmer", 0) }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("owner", 0) }),
    ]);
    adminToken = aRes.body.token;
    farmerToken = fRes.body.token;
    ownerToken = oRes.body.token;
  });

  it("returns owner KPI stats and monthly revenue series", async () => {
    const res = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.stats.total_equipment).toBeGreaterThan(0);
    expect(res.body.monthly_series).toHaveLength(6);

    const farmerDenied = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerDenied.status).toBe(403);
  });

  it("blocks non-admins from admin endpoints", async () => {
    const res1 = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(res1.status).toBe(403);

    const res2 = await request(app)
      .patch("/api/admin/verifications/1")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ decision: "approved" });
    expect(res2.status).toBe(403);
  });

  it("allows admin to verify owners, resolve reports, moderate equipment, and block self-deactivation", async () => {
    const overview = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.stats.total_farmers).toBeGreaterThanOrEqual(10);
    expect(overview.body.category_breakdown).toHaveLength(8);

    // Approve pending verification (5th seeded owner)
    const pendingOwner = overview.body.verifications.find(
      (v: { status: string }) => v.status === "pending"
    );
    expect(pendingOwner).toBeDefined();

    const verifyRes = await request(app)
      .patch(`/api/admin/verifications/${pendingOwner.owner_user_id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "approved" });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verification_status).toBe("verified");

    // Resolve open report without flagging, and verify missing report returns 404
    const openReport = overview.body.reports.find(
      (r: { status: string }) => r.status === "open"
    );
    if (openReport) {
      const repRes = await request(app)
        .patch(`/api/admin/reports/${openReport.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "resolved", flagEquipment: false });
      expect(repRes.status).toBe(200);
    }

    const missingReport = await request(app)
      .patch("/api/admin/reports/999999")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved" });
    expect(missingReport.status).toBe(404);

    // Admin cannot deactivate own account
    const selfDeact = await request(app)
      .patch(`/api/admin/users/${adminId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ is_active: false });
    expect(selfDeact.status).toBe(400);
    expect(selfDeact.body.code).toBe("SELF_DEACTIVATION_BLOCKED");

    // Equipment moderation pause & reactivate
    const eqId = overview.body.equipment[0].id;
    const pauseRes = await request(app)
      .patch(`/api/admin/equipment/${eqId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "paused" });
    expect(pauseRes.status).toBe(200);

    await request(app)
      .patch(`/api/admin/equipment/${eqId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "active" });
  });

  it("retrieves and marks notifications as read", async () => {
    const getRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(getRes.status).toBe(200);
    expect(Array.isArray(getRes.body.notifications)).toBe(true);

    const readRes = await request(app)
      .patch("/api/notifications/read")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(readRes.status).toBe(200);
  });
});
