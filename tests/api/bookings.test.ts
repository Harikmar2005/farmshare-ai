import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { getTestApp, getDemoUserId } from "./testApp.ts";

describe("Bookings Conflict Prevention, State Transitions, and Reviews", () => {
  const app = getTestApp();
  let farmer1Token = "";
  let farmer2Token = "";
  let owner1Token = "";
  let owner2Token = "";
  let targetEquipId = 0;

  beforeAll(async () => {
    const [f1, f2, o1, o2] = await Promise.all([
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("farmer", 0) }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("farmer", 1) }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("owner", 0) }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("owner", 1) }),
    ]);
    farmer1Token = f1.body.token;
    farmer2Token = f2.body.token;
    owner1Token = o1.body.token;
    owner2Token = o2.body.token;

    const ownerOverview = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${owner1Token}`);
    targetEquipId = ownerOverview.body.listings[0].id;
  });

  it("calculates total price server-side and prevents double-booking or blocked-date booking", async () => {
    const testDate = "2027-03-10";

    const create1 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: testDate,
        duration_type: "hours",
        duration_value: 3,
        notes: "Samba puddling",
      });
    expect(create1.status).toBe(201);
    expect(create1.body.status).toBe("Pending");
    expect(create1.body.total_price).toBeGreaterThan(0);

    // Second farmer requesting same equipment on same date must receive 409 conflict
    const conflictRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: testDate,
        duration_type: "days",
        duration_value: 1,
      });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.code).toBe("BOOKING_CONFLICT");

    // Owner blocks another date -> booking on blocked date must also return 409
    const blockedDate = "2027-03-18";
    await request(app)
      .post(`/api/equipment/${targetEquipId}/availability`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ blocked_date: blockedDate, reason: "Maintenance" });

    const blockedBookRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: blockedDate,
        duration_type: "days",
        duration_value: 1,
      });
    expect(blockedBookRes.status).toBe(409);
    expect(blockedBookRes.body.error).toContain("Maintenance");
  });

  it("enforces strict role permissions and valid booking status transitions", async () => {
    const testDate = "2027-04-02";
    const created = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: testDate,
        duration_type: "days",
        duration_value: 1,
      });
    const bookingId = created.body.id as number;

    // Unrelated owner2 cannot accept or reject
    const wrongOwner = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner2Token}`)
      .send({ status: "Accepted" });
    expect(wrongOwner.status).toBe(403);

    // Farmer cannot accept own booking
    const farmerAccept = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Accepted" });
    expect(farmerAccept.status).toBe(403);

    // Owner cannot mark Pending directly Completed (must be Accepted first)
    const skipStep = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Completed" });
    expect(skipStep.status).toBe(409);
    expect(skipStep.body.code).toBe("INVALID_STATUS_TRANSITION");

    // Owner accepts -> then completes
    const acceptRes = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });
    expect(acceptRes.status).toBe(200);

    const completeRes = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Completed" });
    expect(completeRes.status).toBe(200);

    // Terminal state Completed cannot transition to Rejected or Cancelled
    const postComplete = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Cancelled" });
    expect(postComplete.status).toBe(409);

    // Farmer2 (not booking owner) cannot review this booking (IDOR -> 403)
    const unauthorizedReview = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({ booking_id: bookingId, rating: 1, comment: "Not my booking" });
    expect(unauthorizedReview.status).toBe(403);

    // Farmer1 can submit review once, second attempt returns 409
    const rev1 = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ booking_id: bookingId, rating: 5, comment: "Delivered right on time." });
    expect(rev1.status).toBe(201);

    const rev2 = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ booking_id: bookingId, rating: 4, comment: "Duplicate attempt" });
    expect(rev2.status).toBe(409);

    // IDOR check on GET /api/bookings/:id
    const ownGet = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${farmer1Token}`);
    expect(ownGet.status).toBe(200);

    const ownerGet = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${owner1Token}`);
    expect(ownerGet.status).toBe(200);

    const idorFarmer = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${farmer2Token}`);
    expect(idorFarmer.status).toBe(403);

    const idorOwner = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${owner2Token}`);
    expect(idorOwner.status).toBe(403);

    const badBookingId = await request(app)
      .patch("/api/bookings/not-an-id/status")
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });
    expect(badBookingId.status).toBe(400);

    // Admin cannot self-book equipment they own
    const adminLogin = await request(app)
      .post("/api/auth/demo-login")
      .send({ userId: getDemoUserId("admin", 0) });
    const adminToken = adminLogin.body.token as string;
    const adminEquip = await request(app)
      .post("/api/equipment")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        category_id: 1,
        name: "Admin Test Cultivator",
        description: "Test implement for self-booking rule validation.",
        price_per_hour: 400,
        price_per_day: 2500,
        district: "Thanjavur",
      });
    expect(adminEquip.status).toBe(201);
    const selfBook = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        equipment_id: adminEquip.body.id,
        booking_date: "2027-09-01",
        duration_type: "days",
        duration_value: 1,
      });
    expect(selfBook.status).toBe(400);
    expect(selfBook.body.code).toBe("SELF_BOOKING_NOT_ALLOWED");
    await request(app)
      .delete(`/api/equipment/${adminEquip.body.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    // Farmer can report a listing
    const repRes = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        reason: "Pricing clarification",
        details: "Diesel inclusion detail",
      });
    expect(repRes.status).toBe(201);
  });
});
