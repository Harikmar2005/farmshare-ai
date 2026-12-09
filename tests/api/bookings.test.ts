import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { bodyAs, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

interface BookingBody {
  id: number;
  status: string;
  total_price: number;
  code?: string;
  error?: string;
}

describe("Bookings Conflict Prevention, State Transitions, and Reviews", () => {
  const app = getTestApp();
  let farmer1Token = "";
  let farmer2Token = "";
  let owner1Token = "";
  let owner2Token = "";
  let targetEquipId = 0;

  beforeAll(async () => {
    const [f1, f2, o1, o2] = await Promise.all([
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("farmer", 0) }),
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("farmer", 1) }),
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("owner", 0) }),
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("owner", 1) }),
    ]);
    farmer1Token = bodyAs<{ token: string }>(f1).token;
    farmer2Token = bodyAs<{ token: string }>(f2).token;
    owner1Token = bodyAs<{ token: string }>(o1).token;
    owner2Token = bodyAs<{ token: string }>(o2).token;

    const ownerOverview = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${owner1Token}`);
    targetEquipId = bodyAs<{ listings: Array<{ id: number }> }>(ownerOverview).listings[0].id;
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
    const b1Body = bodyAs<BookingBody>(create1);
    expect(create1.status).toBe(201);
    expect(b1Body.status).toBe("Pending");
    expect(b1Body.total_price).toBeGreaterThan(0);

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
    const conflictBody = bodyAs<BookingBody & { alternatives?: Array<{ id: number }> }>(
      conflictRes
    );
    expect(conflictBody.code).toBe("BOOKING_CONFLICT");
    expect(Array.isArray(conflictBody.alternatives)).toBe(true);
    expect(conflictBody.alternatives!.every((a) => a.id !== targetEquipId)).toBe(true);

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
    expect(bodyAs<BookingBody>(blockedBookRes).error).toContain("Maintenance");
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
    const bookingId = bodyAs<BookingBody>(created).id;

    const wrongOwner = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner2Token}`)
      .send({ status: "Accepted" });
    expect(wrongOwner.status).toBe(403);

    const farmerAccept = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Accepted" });
    expect(farmerAccept.status).toBe(403);

    const skipStep = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Completed" });
    expect(skipStep.status).toBe(409);
    expect(bodyAs<BookingBody>(skipStep).code).toBe("INVALID_STATUS_TRANSITION");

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

    const postComplete = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Cancelled" });
    expect(postComplete.status).toBe(409);

    const unauthorizedReview = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${farmer2Token}`)
      .send({ booking_id: bookingId, rating: 1, comment: "Not my booking" });
    expect(unauthorizedReview.status).toBe(403);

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

    const adminToken = getDemoUserToken("admin", 0);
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
    const adminEquipId = bodyAs<{ id: number }>(adminEquip).id;

    const selfBook = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        equipment_id: adminEquipId,
        booking_date: "2027-09-01",
        duration_type: "days",
        duration_value: 1,
      });
    expect(selfBook.status).toBe(400);
    expect(bodyAs<BookingBody>(selfBook).code).toBe("SELF_BOOKING_NOT_ALLOWED");
    await request(app)
      .delete(`/api/equipment/${adminEquipId}`)
      .set("Authorization", `Bearer ${adminToken}`);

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

  it("validates Delivery requires delivery_village and persists fulfillment + intended_use across booking lists", async () => {
    const missingVillage = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: "2027-10-12",
        duration_type: "days",
        duration_value: 1,
        fulfillment: "Delivery",
        intended_use: "Harvesting",
      });
    expect(missingVillage.status).toBe(400);
    expect(bodyAs<BookingBody>(missingVillage).code).toBe("VALIDATION_ERROR");

    const validDelivery = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: "2027-10-15",
        duration_type: "days",
        duration_value: 1,
        fulfillment: "Delivery",
        delivery_village: "Pattukkottai",
        intended_use: "Harvesting",
        notes: "West canal road",
      });
    expect(validDelivery.status).toBe(201);
    const createdId = bodyAs<BookingBody>(validDelivery).id;

    const adminToken = getDemoUserToken("admin", 0);
    const [farmerList, ownerOverview, adminOverview] = await Promise.all([
      request(app).get("/api/bookings").set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get("/api/owner/overview").set("Authorization", `Bearer ${owner1Token}`),
      request(app).get("/api/admin/overview").set("Authorization", `Bearer ${adminToken}`),
    ]);

    type ListBooking = {
      id: number;
      fulfillment: string;
      delivery_village: string | null;
      intended_use: string | null;
    };

    const fRow = bodyAs<{ bookings: ListBooking[] }>(farmerList).bookings.find(
      (b) => b.id === createdId
    );
    const oRow = bodyAs<{ bookings: ListBooking[] }>(ownerOverview).bookings.find(
      (b) => b.id === createdId
    );
    const aRow = bodyAs<{ bookings: ListBooking[] }>(adminOverview).bookings.find(
      (b) => b.id === createdId
    );

    for (const row of [fRow, oRow, aRow]) {
      expect(row).toBeDefined();
      expect(row?.fulfillment).toBe("Delivery");
      expect(row?.delivery_village).toBe("Pattukkottai");
      expect(row?.intended_use).toBe("Harvesting");
    }
  });
});
