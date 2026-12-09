import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { bodyAs, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

interface EquipmentRow {
  id: number;
  name: string;
  district: string;
  price_per_hour: number;
  distance_km: number;
}

describe("Equipment Catalog, Filtering, Pagination, and Owner CRUD", () => {
  const app = getTestApp();
  let owner1Token = "";
  let owner2Token = "";
  let farmerToken = "";
  let createdEquipId = 0;

  beforeAll(async () => {
    const [o1, o2, f1] = await Promise.all([
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("owner", 0) }),
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("owner", 1) }),
      request(app)
        .post("/api/auth/demo-login")
        .send({ userId: getDemoUserId("farmer", 0) }),
    ]);
    owner1Token = bodyAs<{ token: string }>(o1).token;
    owner2Token = bodyAs<{ token: string }>(o2).token;
    farmerToken = bodyAs<{ token: string }>(f1).token;
  });

  it("lists all 8 agricultural categories and supports pagination + filters", async () => {
    const catRes = await request(app).get("/api/categories");
    expect(catRes.status).toBe(200);
    expect(bodyAs<{ categories: unknown[] }>(catRes).categories).toHaveLength(8);

    const page1 = await request(app).get("/api/equipment?page=1&limit=10");
    const page1Body = bodyAs<{
      equipment: EquipmentRow[];
      pagination: { total: number; totalPages: number };
    }>(page1);
    expect(page1.status).toBe(200);
    expect(page1Body.equipment).toHaveLength(10);
    expect(page1Body.pagination.total).toBeGreaterThanOrEqual(28);
    expect(page1Body.pagination.totalPages).toBeGreaterThanOrEqual(3);

    const harvesters = await request(app).get("/api/equipment?category=harvesting&sort=price_asc");
    const harvItems = bodyAs<{ equipment: EquipmentRow[] }>(harvesters).equipment;
    expect(harvesters.status).toBe(200);
    expect(harvItems.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < harvItems.length; i++) {
      expect(harvItems[i].price_per_hour).toBeGreaterThanOrEqual(harvItems[i - 1].price_per_hour);
    }

    const searchRes = await request(app).get("/api/equipment?search=solar&district=Coimbatore");
    const searchItems = bodyAs<{ equipment: EquipmentRow[] }>(searchRes).equipment;
    expect(searchRes.status).toBe(200);
    expect(searchItems.some((e) => e.name.includes("Solar"))).toBe(true);

    const nearCoimbatore = await request(app).get(
      "/api/equipment?nearDistrict=Coimbatore&sort=distance&page=1&limit=10"
    );
    const nearItems = bodyAs<{ equipment: EquipmentRow[] }>(nearCoimbatore).equipment;
    expect(nearCoimbatore.status).toBe(200);
    expect(nearItems[0].district).toBe("Coimbatore");
    for (let i = 1; i < nearItems.length; i++) {
      expect(nearItems[i].distance_km).toBeGreaterThanOrEqual(nearItems[i - 1].distance_km);
    }
  });

  it("validates equipment detail IDs and returns availability + reviews", async () => {
    const badId = await request(app).get("/api/equipment/abc");
    expect(badId.status).toBe(400);

    const missing = await request(app).get("/api/equipment/999999");
    expect(missing.status).toBe(404);

    const detail = await request(app).get("/api/equipment/1");
    const detailBody = bodyAs<{
      equipment: { id: number };
      blocked_dates: unknown[];
      booked_dates: unknown[];
    }>(detail);
    expect(detail.status).toBe(200);
    expect(detailBody.equipment.id).toBe(1);
    expect(Array.isArray(detailBody.blocked_dates)).toBe(true);
    expect(Array.isArray(detailBody.booked_dates)).toBe(true);
  });

  it("blocks farmers from creating listings and enforces owner CRUD + cross-owner isolation", async () => {
    const forbiddenCreate = await request(app)
      .post("/api/equipment")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        category_id: 1,
        name: "Unauthorized Tractor",
        description: "Farmers should not be able to list machines directly.",
        price_per_hour: 500,
        price_per_day: 3000,
        district: "Thanjavur",
      });
    expect(forbiddenCreate.status).toBe(403);

    const createRes = await request(app)
      .post("/api/equipment")
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({
        category_id: 3,
        name: "Test 10HP Borewell Solar Pump",
        tamil_name: "சோதனை சூரிய சக்தி பம்ப்",
        description: "Portable 10HP solar centrifugal irrigation unit with quick-lock pipes.",
        price_per_hour: 320,
        price_per_day: 1850,
        district: "Thanjavur",
        town: "Orathanadu",
        condition: "Excellent",
        suitable_crops: ["Paddy", "Banana"],
      });
    expect(createRes.status).toBe(201);
    createdEquipId = bodyAs<{ id: number }>(createRes).id;

    const crossEdit = await request(app)
      .put(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner2Token}`)
      .send({ price_per_hour: 999 });
    expect(crossEdit.status).toBe(403);

    const crossDelete = await request(app)
      .delete(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner2Token}`);
    expect(crossDelete.status).toBe(403);

    const ownEdit = await request(app)
      .put(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ price_per_hour: 340, is_available: true });
    expect(ownEdit.status).toBe(200);

    const badPut = await request(app)
      .put("/api/equipment/invalid-id")
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ price_per_hour: 300 });
    expect(badPut.status).toBe(400);

    const blockRes = await request(app)
      .post(`/api/equipment/${createdEquipId}/availability`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ blocked_date: "2027-02-15", reason: "Annual service" });
    expect(blockRes.status).toBe(200);

    const unblockRes = await request(app)
      .post(`/api/equipment/${createdEquipId}/availability`)
      .set("Authorization", `Bearer ${owner1Token}`)
      .send({ blocked_date: "2027-02-15", unblock: true });
    expect(unblockRes.status).toBe(200);

    const adminToken = getDemoUserToken("admin", 0);
    await request(app)
      .patch(`/api/admin/equipment/${createdEquipId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "paused" });

    const farmerHidden = await request(app)
      .get(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerHidden.status).toBe(404);

    const ownerVisible = await request(app)
      .get(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner1Token}`);
    expect(ownerVisible.status).toBe(200);

    const delRes = await request(app)
      .delete(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner1Token}`);
    expect(delRes.status).toBe(200);
  });

  it("returns up to 4 same-category distance-sorted free alternatives on GET /api/equipment/:id/alternatives", async () => {
    const badId = await request(app).get("/api/equipment/abc/alternatives?date=2028-07-10");
    expect(badId.status).toBe(400);

    const badDate = await request(app).get("/api/equipment/1/alternatives?date=invalid-date");
    expect(badDate.status).toBe(400);

    const missing = await request(app).get("/api/equipment/999999/alternatives?date=2028-07-10");
    expect(missing.status).toBe(404);

    const sourceDetail = bodyAs<{ equipment: { id: number; category_id: number } }>(
      await request(app).get("/api/equipment/1")
    );

    const altRes = await request(app).get("/api/equipment/1/alternatives?date=2028-07-10");
    expect(altRes.status).toBe(200);

    const altBody = bodyAs<{
      equipment_id: number;
      date: string;
      alternatives: Array<{
        id: number;
        category_id: number;
        price_per_hour: number;
        price_per_day: number;
        condition: string;
        distance_km: number;
        next_available_date: string;
        owner_phone?: string;
      }>;
    }>(altRes);

    expect(altBody.equipment_id).toBe(1);
    expect(altBody.date).toBe("2028-07-10");
    expect(altBody.alternatives.length).toBeGreaterThan(0);
    expect(altBody.alternatives.length).toBeLessThanOrEqual(4);

    for (let i = 0; i < altBody.alternatives.length; i += 1) {
      const item = altBody.alternatives[i];
      expect(item.id).not.toBe(1);
      expect(item.category_id).toBe(sourceDetail.equipment.category_id);
      expect(item.price_per_hour).toBeGreaterThan(0);
      expect(item.price_per_day).toBeGreaterThan(0);
      expect(item.condition).toBeTruthy();
      expect(item.next_available_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(item.owner_phone).toBeUndefined();
      if (i > 0) {
        expect(item.distance_km).toBeGreaterThanOrEqual(altBody.alternatives[i - 1].distance_km);
      }
    }
  });
});
