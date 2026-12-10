import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { bodyAs, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

interface AdminOverviewBody {
  stats: { total_farmers: number };
  category_breakdown: unknown[];
  verifications: Array<{ owner_user_id: number; status: string }>;
  reports: Array<{ id: number; status: string }>;
  equipment: Array<{ id: number }>;
}

describe("Owner Overview, Admin Governance, and Notifications", () => {
  const app = getTestApp();
  let adminToken = "";
  let adminId = 0;
  let farmerToken = "";
  let ownerToken = "";

  beforeAll(async () => {
    adminId = getDemoUserId("admin", 0);
    adminToken = getDemoUserToken("admin", 0);
    const [fRes, oRes] = await Promise.all([
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("farmer", 0) }),
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("owner", 0) }),
    ]);
    farmerToken = bodyAs<{ token: string }>(fRes).token;
    ownerToken = bodyAs<{ token: string }>(oRes).token;
  });

  it("returns owner KPI stats and database-derived monthly revenue series", async () => {
    const res = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${ownerToken}`);
    const body = bodyAs<{
      stats: { total_equipment: number; total_earnings: number; confirmed_bookings: number };
      monthly_series: Array<{ month: string; rentals: number; revenue: number }>;
    }>(res);
    expect(res.status).toBe(200);
    expect(body.stats.total_equipment).toBeGreaterThan(0);
    expect(body.monthly_series).toHaveLength(6);

    const seriesRevenue = body.monthly_series.reduce((sum, entry) => sum + entry.revenue, 0);
    const seriesRentals = body.monthly_series.reduce((sum, entry) => sum + entry.rentals, 0);
    expect(seriesRevenue).toBe(body.stats.total_earnings);
    expect(seriesRentals).toBe(body.stats.confirmed_bookings);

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
    const overviewBody = bodyAs<AdminOverviewBody>(overview);
    expect(overview.status).toBe(200);
    expect(overviewBody.stats.total_farmers).toBeGreaterThanOrEqual(10);
    expect(overviewBody.category_breakdown).toHaveLength(8);

    const pendingOwner = overviewBody.verifications.find((v) => v.status === "pending");
    expect(pendingOwner).toBeDefined();

    const verifyRes = await request(app)
      .patch(`/api/admin/verifications/${pendingOwner!.owner_user_id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "approved" });
    expect(verifyRes.status).toBe(200);
    expect(bodyAs<{ verification_status: string }>(verifyRes).verification_status).toBe("verified");

    const openReport = overviewBody.reports.find((r) => r.status === "open");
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

    const selfDeact = await request(app)
      .patch(`/api/admin/users/${adminId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ is_active: false });
    expect(selfDeact.status).toBe(400);
    expect(bodyAs<{ code: string }>(selfDeact).code).toBe("SELF_DEACTIVATION_BLOCKED");

    const eqId = overviewBody.equipment[0].id;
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
    expect(Array.isArray(bodyAs<{ notifications: unknown[] }>(getRes).notifications)).toBe(true);

    const readRes = await request(app)
      .patch("/api/notifications/read")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(readRes.status).toBe(200);
  });
});
