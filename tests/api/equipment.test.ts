import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { getTestApp, getDemoUserId } from "./testApp.ts";

describe("Equipment Catalog, Filtering, Pagination, and Owner CRUD", () => {
  const app = getTestApp();
  let owner1Token = "";
  let owner2Token = "";
  let farmerToken = "";
  let createdEquipId = 0;

  beforeAll(async () => {
    const [o1, o2, f1] = await Promise.all([
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("owner", 0) }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("owner", 1) }),
      request(app).post("/api/auth/demo-login").send({ userId: getDemoUserId("farmer", 0) }),
    ]);
    owner1Token = o1.body.token;
    owner2Token = o2.body.token;
    farmerToken = f1.body.token;
  });

  it("lists all 8 agricultural categories and supports pagination + filters", async () => {
    const catRes = await request(app).get("/api/categories");
    expect(catRes.status).toBe(200);
    expect(catRes.body.categories).toHaveLength(8);

    const page1 = await request(app).get("/api/equipment?page=1&limit=10");
    expect(page1.status).toBe(200);
    expect(page1.body.equipment).toHaveLength(10);
    expect(page1.body.pagination.total).toBeGreaterThanOrEqual(28);
    expect(page1.body.pagination.totalPages).toBeGreaterThanOrEqual(3);

    const harvesters = await request(app).get("/api/equipment?category=harvesting&sort=price_asc");
    expect(harvesters.status).toBe(200);
    expect(harvesters.body.equipment.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < harvesters.body.equipment.length; i++) {
      expect(harvesters.body.equipment[i].price_per_hour).toBeGreaterThanOrEqual(
        harvesters.body.equipment[i - 1].price_per_hour
      );
    }

    const searchRes = await request(app).get("/api/equipment?search=solar&district=Coimbatore");
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.equipment.some((e: { name: string }) => e.name.includes("Solar"))).toBe(true);

    // Verify SQL-level Haversine distance ordering across pagination
    const nearCoimbatore = await request(app).get(
      "/api/equipment?nearDistrict=Coimbatore&sort=distance&page=1&limit=10"
    );
    expect(nearCoimbatore.status).toBe(200);
    expect(nearCoimbatore.body.equipment[0].district).toBe("Coimbatore");
    for (let i = 1; i < nearCoimbatore.body.equipment.length; i++) {
      expect(nearCoimbatore.body.equipment[i].distance_km).toBeGreaterThanOrEqual(
        nearCoimbatore.body.equipment[i - 1].distance_km
      );
    }
  });

  it("validates equipment detail IDs and returns availability + reviews", async () => {
    const badId = await request(app).get("/api/equipment/abc");
    expect(badId.status).toBe(400);

    const missing = await request(app).get("/api/equipment/999999");
    expect(missing.status).toBe(404);

    const detail = await request(app).get("/api/equipment/1");
    expect(detail.status).toBe(200);
    expect(detail.body.equipment.id).toBe(1);
    expect(Array.isArray(detail.body.blocked_dates)).toBe(true);
    expect(Array.isArray(detail.body.booked_dates)).toBe(true);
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
    createdEquipId = createRes.body.id;

    // Cross-owner edit & delete must return 403
    const crossEdit = await request(app)
      .put(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner2Token}`)
      .send({ price_per_hour: 999 });
    expect(crossEdit.status).toBe(403);

    const crossDelete = await request(app)
      .delete(`/api/equipment/${createdEquipId}`)
      .set("Authorization", `Bearer ${owner2Token}`);
    expect(crossDelete.status).toBe(403);

    // Owner1 can update and block/unblock availability dates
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

    // Paused equipment is hidden from farmers/public on GET /:id but visible to its owner
    const adminLogin = await request(app)
      .post("/api/auth/demo-login")
      .send({ userId: getDemoUserId("admin", 0) });
    await request(app)
      .patch(`/api/admin/equipment/${createdEquipId}/status`)
      .set("Authorization", `Bearer ${adminLogin.body.token}`)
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
});
