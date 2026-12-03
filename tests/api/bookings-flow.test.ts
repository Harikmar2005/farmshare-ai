import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { getTestApp, getDemoUserId, getDemoUserToken } from "./testApp.ts";

describe("Full Booking Lifecycle, Authorization & Review Flow", () => {
  const app = getTestApp();
  let farmer1Token = "";
  let farmer2Token = "";
  let owner1Token = "";
  let owner2Token = "";
  let adminToken = "";
  let farmer1Id = 0;
  let owner1Id = 0;
  let owner1EquipId = 0;
  let owner1AltEquipId = 0;

  beforeAll(async () => {
    farmer1Id = getDemoUserId("farmer", 0);
    owner1Id = getDemoUserId("owner", 0);
    farmer1Token = getDemoUserToken("farmer", 0);
    farmer2Token = getDemoUserToken("farmer", 1);
    owner1Token = getDemoUserToken("owner", 0);
    owner2Token = getDemoUserToken("owner", 1);
    adminToken = getDemoUserToken("admin", 0);

    const ownerOverview = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${owner1Token}`);
    owner1EquipId = ownerOverview.body.listings[0].id;
    owner1AltEquipId = ownerOverview.body.listings[1]?.id || owner1EquipId;
  });

  it("prevents double-booking (409), blocked-date booking (409), self-booking (400), and owner booking (403)", async () => {
    const sharedDate = "2028-01-15";

    const firstBooking = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: owner1EquipId,
        booking_date: sharedDate,
        duration_type: "hours",
        duration_value: 4,
        notes: "Primary flow test",
      });
    expect(firstBooking.status).toBe(201);

    // Double booking by another farmer on the same active date -> 409
    const doubleBook = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({
        equipment_id: owner1EquipId,
        booking_date: sharedDate,
        duration_type: "days",
        duration_value: 1,
      });
    expect(doubleBook.status).toBe(409);
    expect(doubleBook.body.code).toBe("BOOKING_CONFLICT");

    // Blocked date -> 409
    const blockedDate = "2028-01-20";
    const blockRes = await request(app)
      .post(`/api/equipment/${owner1EquipId}/availability`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ blocked_date: blockedDate, reason: "Engine overhaul" });
    expect(blockRes.status).toBe(200);

    const bookBlocked = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: owner1EquipId,
        booking_date: blockedDate,
        duration_type: "days",
        duration_value: 1,
      });
    expect(bookBlocked.status).toBe(409);

    // Owner role cannot call POST /api/bookings -> 403
    const ownerCannotBook = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${owner2Token}`)
      .send({
        equipment_id: owner1EquipId,
        booking_date: "2028-01-25",
        duration_type: "days",
        duration_value: 1,
      });
    expect(ownerCannotBook.status).toBe(403);

    // Self-booking (admin owning a listing and attempting to book it) -> 400
    const adminListing = await request(app)
      .post("/api/equipment")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        category_id: 1,
        name: "Flow Self-Book Guard Tiller",
        description: "Temporary equipment used to assert self-booking prevention.",
        price_per_hour: 350,
        price_per_day: 2100,
        district: "Thanjavur",
      });
    expect(adminListing.status).toBe(201);

    const selfBook = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        equipment_id: adminListing.body.id,
        booking_date: "2028-02-01",
        duration_type: "days",
        duration_value: 1,
      });
    expect(selfBook.status).toBe(400);
    expect(selfBook.body.code).toBe("SELF_BOOKING_NOT_ALLOWED");

    await request(app)
      .delete(`/api/equipment/${adminListing.body.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
  });

  it("verifies all valid & invalid status transitions and role enforcement", async () => {
    // 1. Pending -> Accepted -> Completed
    const b1 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: owner1EquipId,
        booking_date: "2028-02-10",
        duration_type: "days",
        duration_value: 1,
      });
    expect(b1.status).toBe(201);
    const id1 = b1.body.id as number;

    // Farmer cannot accept -> 403
    const farmerAccept = await request(app)
      .patch(`/api/bookings/${id1}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Accepted" });
    expect(farmerAccept.status).toBe(403);

    // Pending -> Completed is invalid -> 409
    const pendingToComplete = await request(app)
      .patch(`/api/bookings/${id1}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Completed" });
    expect(pendingToComplete.status).toBe(409);

    // Review rejected while Pending -> 400
    const reviewPending = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ booking_id: id1, rating: 5, comment: "Premature review" });
    expect(reviewPending.status).toBe(400);

    // Pending -> Accepted (valid)
    const acceptRes = await request(app)
      .patch(`/api/bookings/${id1}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });
    expect(acceptRes.status).toBe(200);

    // Review rejected while Accepted (must be Completed) -> 400
    const reviewAccepted = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ booking_id: id1, rating: 5, comment: "Not completed yet" });
    expect(reviewAccepted.status).toBe(400);

    // Accepted -> Completed (valid)
    const completeRes = await request(app)
      .patch(`/api/bookings/${id1}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Completed" });
    expect(completeRes.status).toBe(200);

    // Completed -> Cancelled (invalid) -> 409
    const completedToCancelled = await request(app)
      .patch(`/api/bookings/${id1}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Cancelled" });
    expect(completedToCancelled.status).toBe(409);

    // Review succeeds after Completed -> 201, duplicate -> 409
    const revOk = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ booking_id: id1, rating: 5, comment: "Smooth operation in paddy field." });
    expect(revOk.status).toBe(201);

    const revDup = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ booking_id: id1, rating: 4, comment: "Second review not allowed." });
    expect(revDup.status).toBe(409);

    // 2. Pending -> Rejected (valid), Rejected -> Accepted (invalid)
    const b2 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: owner1AltEquipId,
        booking_date: "2028-02-11",
        duration_type: "hours",
        duration_value: 2,
      });
    const id2 = b2.body.id as number;

    const rejectRes = await request(app)
      .patch(`/api/bookings/${id2}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Rejected" });
    expect(rejectRes.status).toBe(200);

    const rejectedToAccepted = await request(app)
      .patch(`/api/bookings/${id2}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });
    expect(rejectedToAccepted.status).toBe(409);

    // 3. Pending -> Cancelled (valid), Cancelled -> Accepted (invalid)
    const b3 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: owner1AltEquipId,
        booking_date: "2028-02-12",
        duration_type: "hours",
        duration_value: 2,
      });
    const id3 = b3.body.id as number;

    const cancelPending = await request(app)
      .patch(`/api/bookings/${id3}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Cancelled" });
    expect(cancelPending.status).toBe(200);

    const cancelledToAccepted = await request(app)
      .patch(`/api/bookings/${id3}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });
    expect(cancelledToAccepted.status).toBe(409);

    // 4. Accepted -> Cancelled (valid by farmer)
    const b4 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: owner1AltEquipId,
        booking_date: "2028-02-13",
        duration_type: "days",
        duration_value: 1,
      });
    const id4 = b4.body.id as number;

    await request(app)
      .patch(`/api/bookings/${id4}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });

    const cancelAccepted = await request(app)
      .patch(`/api/bookings/${id4}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Cancelled" });
    expect(cancelAccepted.status).toBe(200);
  });

  it("scopes GET /api/bookings strictly to farmer, owner, or admin", async () => {
    const [farmerRes, otherFarmerRes, ownerRes, adminRes] = await Promise.all([
      request(app).get("/api/bookings").set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${farmer2Token}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${owner1Token}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${adminToken}`),
    ]);

    expect(farmerRes.status).toBe(200);
    expect(
      farmerRes.body.bookings.every((b: { farmer_id: number }) => b.farmer_id === farmer1Id)
    ).toBe(true);

    expect(otherFarmerRes.status).toBe(200);
    expect(
      otherFarmerRes.body.bookings.some((b: { farmer_id: number }) => b.farmer_id === farmer1Id)
    ).toBe(false);

    expect(ownerRes.status).toBe(200);
    expect(
      ownerRes.body.bookings.every((b: { owner_id: number }) => b.owner_id === owner1Id)
    ).toBe(true);

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.bookings.length).toBeGreaterThanOrEqual(farmerRes.body.bookings.length);
  });
});
