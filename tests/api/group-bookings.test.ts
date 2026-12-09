import request from "supertest";
import { describe, expect, it } from "vitest";

import { bodyAs, db, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

describe("Community Group Bookings & Nearby Farmer Privacy API", () => {
  const app = getTestApp();

  it("returns nearby district farmers strictly without phone or email PII", async () => {
    const farmerToken = getDemoUserToken("farmer", 0);
    const res = await request(app)
      .get("/api/farmers/nearby?district=Thanjavur")
      .set("Authorization", `Bearer ${farmerToken}`);

    expect(res.status).toBe(200);
    const body = bodyAs<{ farmers: Array<Record<string, unknown>> }>(res);
    expect(Array.isArray(body.farmers)).toBe(true);
    expect(body.farmers.length).toBeGreaterThan(0);

    for (const f of body.farmers) {
      expect(f).toHaveProperty("id");
      expect(f).toHaveProperty("full_name");
      expect(f).toHaveProperty("district");
      expect(f).not.toHaveProperty("phone");
      expect(f).not.toHaveProperty("email");
      expect(f).not.toHaveProperty("password_hash");
    }
  });

  it("enforces group quorum (Open -> Ready), blocks premature owner confirmation, confirms when Ready, and detects solo/group overlaps", async () => {
    const farmer1Id = getDemoUserId("farmer", 0);
    const farmer2Id = getDemoUserId("farmer", 1);
    const farmer1Token = getDemoUserToken("farmer", 0);
    const farmer2Token = getDemoUserToken("farmer", 1);
    const adminToken = getDemoUserToken("admin", 0);

    // Find an active equipment item not owned by farmers (owned by demo owner)
    const equip = db
      .prepare(
        "SELECT id, owner_id FROM equipment WHERE status = 'active' AND is_available = 1 LIMIT 1"
      )
      .get() as { id: number; owner_id: number };

    const ownerRow = db
      .prepare("SELECT id, email, role, full_name, token_version FROM users WHERE id = ?")
      .get(equip.owner_id) as {
      id: number;
      email: string;
      role: "owner";
      full_name: string;
      token_version: number;
    };
    const { signToken } = await import("../../server/auth.ts");
    const ownerToken = signToken(ownerRow);

    const groupDate = "2028-11-18";

    // 1. Organizer farmer 1 creates group booking inviting farmer 2 (min_participants: 2)
    const createRes = await request(app)
      .post("/api/group-bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: equip.id,
        booking_date: groupDate,
        duration_type: "days",
        duration_value: 1,
        fulfillment: "Delivery",
        delivery_village: "Orathanadu",
        intended_use: "Harvesting",
        min_participants: 2,
        participant_farmer_ids: [farmer2Id],
        include_operator: true,
        include_fuel: false,
        estimated_distance_km: 12,
        notes: "Group harvest request",
      });

    expect(createRes.status).toBe(201);
    const created = bodyAs<{
      id: number;
      status: string;
      estimated_total: number;
      per_participant_share_inr: number;
      cost_breakdown: { delivery_charge_inr: number; operator_charge_inr: number };
    }>(createRes);
    expect(created.status).toBe("Open");
    expect(created.estimated_total).toBeGreaterThan(0);
    expect(created.cost_breakdown.delivery_charge_inr).toBeGreaterThan(0);
    expect(created.cost_breakdown.operator_charge_inr).toBeGreaterThan(0);

    // 2. Owner cannot confirm before quorum (409 GROUP_QUORUM_NOT_MET)
    const prematureConfirm = await request(app)
      .patch(`/api/group-bookings/${created.id}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ action: "confirm" });
    expect(prematureConfirm.status).toBe(409);
    expect(bodyAs<{ code: string }>(prematureConfirm).code).toBe("GROUP_QUORUM_NOT_MET");

    // 3. Farmer 2 accepts invitation -> transitions Open -> Ready
    const acceptRes = await request(app)
      .post(`/api/group-bookings/${created.id}/respond`)
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({ decision: "Accepted" });
    expect(acceptRes.status).toBe(200);
    expect(bodyAs<{ group_status: string; accepted_count: number }>(acceptRes)).toEqual({
      ok: true,
      group_status: "Ready",
      accepted_count: 2,
    });

    // 4. Withdrawal drops Ready back to Open, then re-accept restores Ready
    const withdrawRes = await request(app)
      .post(`/api/group-bookings/${created.id}/respond`)
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({ decision: "Cancelled" });
    expect(withdrawRes.status).toBe(200);
    expect(bodyAs<{ group_status: string }>(withdrawRes).group_status).toBe("Open");

    await request(app)
      .post(`/api/group-bookings/${created.id}/respond`)
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({ decision: "Accepted" });

    // 5. While Ready, solo booking on same equipment + date returns 409 conflict
    const conflictSolo = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: equip.id,
        booking_date: groupDate,
        duration_type: "days",
        duration_value: 1,
        fulfillment: "Pickup",
      });
    expect(conflictSolo.status).toBe(409);

    // 6. Owner confirms Ready group booking -> Confirmed
    const confirmRes = await request(app)
      .patch(`/api/group-bookings/${created.id}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ action: "confirm" });
    expect(confirmRes.status).toBe(200);
    expect(bodyAs<{ status: string }>(confirmRes).status).toBe("Confirmed");

    // 7. Organizer cannot directly cancel an already Confirmed group booking; admin/owner can
    const orgCancelConfirmed = await request(app)
      .patch(`/api/group-bookings/${created.id}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ action: "cancel" });
    expect(orgCancelConfirmed.status).toBe(409);

    const adminAudit = await request(app)
      .get("/api/admin/audit-logs?limit=20")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminAudit.status).toBe(200);
    const logs = bodyAs<{ audit_logs: Array<{ action: string; entity_id: number }> }>(
      adminAudit
    ).audit_logs;
    expect(
      logs.some((l) => l.action === "GROUP_BOOKING_CREATED" && l.entity_id === created.id)
    ).toBe(true);
    expect(
      logs.some((l) => l.action === "GROUP_BOOKING_CONFIRMED" && l.entity_id === created.id)
    ).toBe(true);

    // Verify farmer listing displays organizer info accurately
    const listRes = await request(app)
      .get("/api/group-bookings")
      .set("Authorization", `Bearer ${farmer1Token}`);
    expect(listRes.status).toBe(200);
    const listed = bodyAs<{
      group_bookings: Array<{ id: number; organizer_farmer_id: number }>;
    }>(listRes).group_bookings;
    expect(listed.find((g) => g.id === created.id)?.organizer_farmer_id).toBe(farmer1Id);

    // Owner view lists group bookings for owner's equipment
    const ownerListRes = await request(app)
      .get("/api/group-bookings")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(ownerListRes.status).toBe(200);
    expect(
      bodyAs<{ group_bookings: Array<{ id: number }> }>(ownerListRes).group_bookings.some(
        (g) => g.id === created.id
      )
    ).toBe(true);
  });

  it("handles invitations declined, open-group join/cancel, blocked dates, and unauthorized actions", async () => {
    const farmer1Token = getDemoUserToken("farmer", 0);
    const farmer2Id = getDemoUserId("farmer", 1);
    const farmer2Token = getDemoUserToken("farmer", 1);
    const farmer3Token = getDemoUserToken("farmer", 2);

    const equip = db
      .prepare(
        "SELECT id, owner_id FROM equipment WHERE status = 'active' AND is_available = 1 LIMIT 1"
      )
      .get() as { id: number; owner_id: number };

    const ownerRow = db
      .prepare("SELECT id, email, role, full_name, token_version FROM users WHERE id = ?")
      .get(equip.owner_id) as {
      id: number;
      email: string;
      role: "owner";
      full_name: string;
      token_version: number;
    };
    const { signToken } = await import("../../server/auth.ts");
    const ownerToken = signToken(ownerRow);

    // Non-existent equipment -> 404
    const missingEquip = await request(app)
      .post("/api/group-bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: 999999,
        booking_date: "2028-11-22",
        duration_type: "days",
        duration_value: 1,
        fulfillment: "Pickup",
        min_participants: 2,
      });
    expect(missingEquip.status).toBe(404);

    // Create Open group on 2028-11-23
    const createOpen = await request(app)
      .post("/api/group-bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: equip.id,
        booking_date: "2028-11-23",
        duration_type: "hours",
        duration_value: 4,
        fulfillment: "Pickup",
        min_participants: 2,
        participant_farmer_ids: [farmer2Id],
      });
    expect(createOpen.status).toBe(201);
    const openId = bodyAs<{ id: number }>(createOpen).id;

    // Duplicate group date on blocked/already-booked solo date -> 409
    await request(app).post("/api/bookings").set("Authorization", `Bearer ${farmer1Token}`).send({
      equipment_id: equip.id,
      booking_date: "2028-11-24",
      duration_type: "days",
      duration_value: 1,
      fulfillment: "Pickup",
    });
    const clashSolo = await request(app)
      .post("/api/group-bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: equip.id,
        booking_date: "2028-11-24",
        duration_type: "days",
        duration_value: 1,
        fulfillment: "Pickup",
        min_participants: 2,
      });
    expect(clashSolo.status).toBe(409);

    // Farmer 2 declines; uninvited farmer 3 cannot decline without participating (403)
    const declineRes = await request(app)
      .post(`/api/group-bookings/${openId}/respond`)
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({ decision: "Declined" });
    expect(declineRes.status).toBe(200);

    const nonPartDecline = await request(app)
      .post(`/api/group-bookings/${openId}/respond`)
      .set("Authorization", `Bearer ${farmer3Token}`)
      .send({ decision: "Declined" });
    expect(nonPartDecline.status).toBe(403);

    // Uninvited farmer 3 can join (Accepted) -> Ready; farmer cannot confirm (403)
    const joinRes = await request(app)
      .post(`/api/group-bookings/${openId}/respond`)
      .set("Authorization", `Bearer ${farmer3Token}`)
      .send({ decision: "Accepted" });
    expect(joinRes.status).toBe(200);

    const farmerConfirm = await request(app)
      .patch(`/api/group-bookings/${openId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ action: "confirm" });
    expect(farmerConfirm.status).toBe(403);

    // Farmer 3 cannot cancel another organizer's group (403); organizer cancels -> Cancelled; double cancel -> 409
    const otherCancel = await request(app)
      .patch(`/api/group-bookings/${openId}/status`)
      .set("Authorization", `Bearer ${farmer3Token}`)
      .send({ action: "cancel" });
    expect(otherCancel.status).toBe(403);

    const orgCancel = await request(app)
      .patch(`/api/group-bookings/${openId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ action: "cancel" });
    expect(orgCancel.status).toBe(200);

    const cancelAgain = await request(app)
      .patch(`/api/group-bookings/${openId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ action: "cancel" });
    expect(cancelAgain.status).toBe(409);
  });
});
