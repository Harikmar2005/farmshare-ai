import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { bodyAs, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

interface BookingContactItem {
  id: number;
  status: string;
  owner_phone: string | null;
  farmer_phone: string | null;
}

function assertNoPhoneKeys(obj: unknown): void {
  if (Array.isArray(obj)) {
    for (const item of obj) assertNoPhoneKeys(item);
    return;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      expect(k.toLowerCase()).not.toContain("phone");
      assertNoPhoneKeys(v);
    }
  }
}

describe("Contact Privacy & Conditional Phone Reveal", () => {
  const app = getTestApp();
  let farmer1Token = "";
  let farmer2Token = "";
  let owner1Token = "";
  let owner2Token = "";
  let adminToken = "";
  let targetEquipId = 0;

  beforeAll(async () => {
    farmer1Token = getDemoUserToken("farmer", 0);
    farmer2Token = getDemoUserToken("farmer", 1);
    owner1Token = getDemoUserToken("owner", 0);
    owner2Token = getDemoUserToken("owner", 1);
    adminToken = getDemoUserToken("admin", 0);

    const ownerOverview = await request(app)
      .get("/api/owner/overview")
      .set("Authorization", `Bearer ${owner1Token}`);
    targetEquipId = bodyAs<{ listings: Array<{ id: number }> }>(ownerOverview).listings[0].id;
  });

  it("never exposes owner_phone or farmer_phone on public equipment or AI match endpoints", async () => {
    const [listRes, detailRes, aiMatchRes] = await Promise.all([
      request(app).get("/api/equipment?page=1&limit=10"),
      request(app).get(`/api/equipment/${targetEquipId}`),
      request(app).post("/api/ai/match").send({
        cropType: "Paddy",
        activity: "Land Preparation",
        farmSizeAcres: 3,
        district: "Thanjavur",
      }),
    ]);

    expect(listRes.status).toBe(200);
    expect(detailRes.status).toBe(200);
    expect(aiMatchRes.status).toBe(200);

    assertNoPhoneKeys(listRes.body);
    assertNoPhoneKeys(detailRes.body);
    assertNoPhoneKeys(aiMatchRes.body);
  });

  it("reveals owner_phone only to booking farmer and farmer_phone only to owner when Accepted or Completed, while blocking third parties with 403", async () => {
    // 1. Create booking (Pending)
    const createRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: "2028-11-10",
        duration_type: "days",
        duration_value: 1,
      });
    expect(createRes.status).toBe(201);
    const bookingId = bodyAs<{ id: number }>(createRes).id;

    // Pending: farmer & owner see null for both; admin sees both
    const [fPending, oPending, aPending, fListPending, oListPending] = await Promise.all([
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${owner1Token}`),
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${adminToken}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${owner1Token}`),
    ]);

    expect(bodyAs<{ booking: BookingContactItem }>(fPending).booking.owner_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(fPending).booking.farmer_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(oPending).booking.owner_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(oPending).booking.farmer_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(aPending).booking.owner_phone).toBeTruthy();
    expect(bodyAs<{ booking: BookingContactItem }>(aPending).booking.farmer_phone).toBeTruthy();

    const fPendingListItem = bodyAs<{ bookings: BookingContactItem[] }>(fListPending).bookings.find(
      (b) => b.id === bookingId
    );
    const oPendingListItem = bodyAs<{ bookings: BookingContactItem[] }>(oListPending).bookings.find(
      (b) => b.id === bookingId
    );
    expect(fPendingListItem?.owner_phone).toBeNull();
    expect(fPendingListItem?.farmer_phone).toBeNull();
    expect(oPendingListItem?.owner_phone).toBeNull();
    expect(oPendingListItem?.farmer_phone).toBeNull();

    // Unrelated users get 403
    const [otherFarmerRes, otherOwnerRes] = await Promise.all([
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${farmer2Token}`),
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${owner2Token}`),
    ]);
    expect(otherFarmerRes.status).toBe(403);
    expect(otherOwnerRes.status).toBe(403);

    // 2. Accept booking -> farmer sees owner_phone (not farmer_phone), owner sees farmer_phone (not owner_phone)
    const acceptRes = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Accepted" });
    expect(acceptRes.status).toBe(200);

    const [fAcc, oAcc, fAccList, oAccList] = await Promise.all([
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${owner1Token}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get("/api/bookings").set("Authorization", `Bearer ${owner1Token}`),
    ]);

    expect(bodyAs<{ booking: BookingContactItem }>(fAcc).booking.owner_phone).toBeTruthy();
    expect(bodyAs<{ booking: BookingContactItem }>(fAcc).booking.farmer_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(oAcc).booking.farmer_phone).toBeTruthy();
    expect(bodyAs<{ booking: BookingContactItem }>(oAcc).booking.owner_phone).toBeNull();

    const fAccItem = bodyAs<{ bookings: BookingContactItem[] }>(fAccList).bookings.find(
      (b) => b.id === bookingId
    );
    const oAccItem = bodyAs<{ bookings: BookingContactItem[] }>(oAccList).bookings.find(
      (b) => b.id === bookingId
    );
    expect(fAccItem?.owner_phone).toBeTruthy();
    expect(fAccItem?.farmer_phone).toBeNull();
    expect(oAccItem?.farmer_phone).toBeTruthy();
    expect(oAccItem?.owner_phone).toBeNull();

    // 3. Complete booking -> phones remain revealed to respective participants
    const completeRes = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Completed" });
    expect(completeRes.status).toBe(200);

    const [fComp, oComp] = await Promise.all([
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${owner1Token}`),
    ]);
    expect(bodyAs<{ booking: BookingContactItem }>(fComp).booking.owner_phone).toBeTruthy();
    expect(bodyAs<{ booking: BookingContactItem }>(fComp).booking.farmer_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(oComp).booking.farmer_phone).toBeTruthy();
    expect(bodyAs<{ booking: BookingContactItem }>(oComp).booking.owner_phone).toBeNull();

    // 4. Rejected & Cancelled bookings return null for both
    const createReject = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: "2028-11-12",
        duration_type: "hours",
        duration_value: 2,
      });
    const rejId = bodyAs<{ id: number }>(createReject).id;
    await request(app)
      .patch(`/api/bookings/${rejId}/status`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ status: "Rejected" });

    const [fRej, oRej] = await Promise.all([
      request(app).get(`/api/bookings/${rejId}`).set("Authorization", `Bearer ${farmer1Token}`),
      request(app).get(`/api/bookings/${rejId}`).set("Authorization", `Bearer ${owner1Token}`),
    ]);
    expect(bodyAs<{ booking: BookingContactItem }>(fRej).booking.owner_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(fRej).booking.farmer_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(oRej).booking.owner_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(oRej).booking.farmer_phone).toBeNull();

    const createCancel = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({
        equipment_id: targetEquipId,
        booking_date: "2028-11-14",
        duration_type: "hours",
        duration_value: 2,
      });
    const cancelId = bodyAs<{ id: number }>(createCancel).id;
    await request(app)
      .patch(`/api/bookings/${cancelId}/status`)
      .set("Authorization", `Bearer ${farmer1Token}`)
      .send({ status: "Cancelled" });

    const fCancel = await request(app)
      .get(`/api/bookings/${cancelId}`)
      .set("Authorization", `Bearer ${farmer1Token}`);
    expect(bodyAs<{ booking: BookingContactItem }>(fCancel).booking.owner_phone).toBeNull();
    expect(bodyAs<{ booking: BookingContactItem }>(fCancel).booking.farmer_phone).toBeNull();

    // Ensure getDemoUserId is referenced cleanly
    expect(getDemoUserId("farmer", 0)).toBeGreaterThan(0);
  });
});
