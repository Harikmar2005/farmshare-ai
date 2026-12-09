import type { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { db } from "../../server/db.ts";
import { categoriesCache, equipmentListCache, LruTtlCache } from "../../server/lib/cache.ts";
import { errorHandler, notFoundHandler } from "../../server/middleware/errorHandler.ts";
import {
  resolveReport,
  reviewOwnerVerification,
  setEquipmentModerationStatus,
  setUserActiveStatus,
} from "../../server/services/adminService.ts";
import {
  createBooking,
  getBookingById,
  updateBookingStatus,
} from "../../server/services/bookingService.ts";
import {
  bodyAs,
  ensureTestSeeded,
  getDemoUserId,
  getDemoUserToken,
  getTestApp,
} from "./testApp.ts";

describe("Cache, Upload Edge Cases, Services, and Error Handler Coverage", () => {
  const app = getTestApp();
  let farmerToken = "";
  let farmerId = 0;
  let ownerToken = "";
  let ownerId = 0;
  let adminToken = "";
  let adminId = 0;
  const createdUploadPaths: string[] = [];

  beforeAll(async () => {
    await ensureTestSeeded();
    farmerId = getDemoUserId("farmer");
    farmerToken = getDemoUserToken("farmer");
    ownerId = getDemoUserId("owner");
    ownerToken = getDemoUserToken("owner");
    adminId = getDemoUserId("admin");
    adminToken = getDemoUserToken("admin");
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const filePath of createdUploadPaths.splice(0)) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  });

  it("enforces LruTtlCache TTL expiration, LRU eviction, refresh, and clear", () => {
    vi.useFakeTimers();
    const cache = new LruTtlCache<string>(2, 1_000);

    cache.set("a", "alpha");
    cache.set("b", "beta");
    expect(cache.size).toBe(2);

    // Accessing "a" promotes it to MRU, so setting "c" evicts "b"
    expect(cache.get("a")).toBe("alpha");
    cache.set("c", "gamma");
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe("alpha");
    expect(cache.get("c")).toBe("gamma");

    // Overwriting existing key keeps capacity at 2 without evicting "a"
    cache.set("c", "gamma-updated");
    expect(cache.size).toBe(2);
    expect(cache.get("a")).toBe("alpha");
    expect(cache.get("c")).toBe("gamma-updated");

    // Expire entries after TTL
    vi.advanceTimersByTime(1_500);
    expect(cache.get("a")).toBeUndefined();

    cache.clear();
    expect(cache.size).toBe(0);
  });

  it("caches equipment & category queries and invalidates on catalog mutation", async () => {
    categoriesCache.clear();
    equipmentListCache.clear();

    const firstCats = await request(app).get("/api/categories");
    expect(firstCats.status).toBe(200);
    expect(categoriesCache.size).toBe(1);

    const secondCats = await request(app).get("/api/categories");
    expect(secondCats.status).toBe(200);

    const firstEquip = await request(app).get("/api/equipment?district=Thanjavur");
    expect(firstEquip.status).toBe(200);
    expect(equipmentListCache.size).toBeGreaterThanOrEqual(1);

    const secondEquip = await request(app).get("/api/equipment?district=Thanjavur");
    expect(secondEquip.status).toBe(200);

    // Mutate catalog via owner create + delete and ensure caches clear
    const created = await request(app)
      .post("/api/equipment")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        category_id: 1,
        name: "Cache Invalidation Test Tiller",
        description: "Temporary listing verifying cache invalidation lifecycle.",
        price_per_hour: 300,
        price_per_day: 1800,
        district: "Thanjavur",
      });
    expect(created.status).toBe(201);
    expect(categoriesCache.size).toBe(0);
    expect(equipmentListCache.size).toBe(0);

    const body = bodyAs<{ id: number }>(created);
    await request(app)
      .delete(`/api/equipment/${body.id}`)
      .set("Authorization", `Bearer ${ownerToken}`);
  });

  it("validates upload edge cases: missing file, bad mimetype, spoofed bytes, and valid PNG", async () => {
    const noFile = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(noFile.status).toBe(400);

    const badMime = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("image", Buffer.from("plain text"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    expect(badMime.status).toBe(400);

    const spoofedJpg = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("image", Buffer.from("not-really-a-jpeg-file"), {
        filename: "fake.jpg",
        contentType: "image/jpeg",
      });
    expect(spoofedJpg.status).toBe(400);

    // Minimal valid 1x1 PNG header + signature bytes
    const pngSignature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90,
      0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const validUpload = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("image", pngSignature, {
        filename: "valid.png",
        contentType: "image/png",
      });
    expect(validUpload.status).toBe(201);
    const uploadBody = bodyAs<{ image_url: string; format: string }>(validUpload);
    expect(uploadBody.format).toBe("png");
    expect(uploadBody.image_url).toMatch(/^\/uploads\/equip_.*\.png$/);
    createdUploadPaths.push(path.resolve(process.cwd(), uploadBody.image_url.replace(/^\//, "")));
  });

  it("handles booking service conflict, paused, self-booking, and authorization branches", () => {
    expect(() =>
      createBooking(
        { id: farmerId, full_name: "Test Farmer" },
        {
          equipment_id: 999999,
          booking_date: "2028-01-15",
          duration_type: "hours",
          duration_value: 2,
        }
      )
    ).toThrow(/not found/i);

    const ownerEquip = db
      .prepare("SELECT id FROM equipment WHERE owner_id = ? LIMIT 1")
      .get(ownerId) as { id: number };
    expect(() =>
      createBooking(
        { id: ownerId, full_name: "Same Owner" },
        {
          equipment_id: ownerEquip.id,
          booking_date: "2028-01-16",
          duration_type: "hours",
          duration_value: 2,
        }
      )
    ).toThrow(/own equipment/i);

    // Temporarily pause equipment and verify 409 conflict
    db.prepare("UPDATE equipment SET is_available = 0 WHERE id = ?").run(ownerEquip.id);
    try {
      expect(() =>
        createBooking(
          { id: farmerId, full_name: "Test Farmer" },
          {
            equipment_id: ownerEquip.id,
            booking_date: "2028-01-17",
            duration_type: "days",
            duration_value: 1,
          }
        )
      ).toThrow(/paused/i);
    } finally {
      db.prepare("UPDATE equipment SET is_available = 1 WHERE id = ?").run(ownerEquip.id);
    }

    // Blocked date in equipment_availability
    db.prepare(
      "INSERT OR IGNORE INTO equipment_availability (equipment_id, blocked_date, reason) VALUES (?, '2029-11-11', 'Annual service')"
    ).run(ownerEquip.id);
    try {
      expect(() =>
        createBooking(
          { id: farmerId, full_name: "Test Farmer" },
          {
            equipment_id: ownerEquip.id,
            booking_date: "2029-11-11",
            duration_type: "days",
            duration_value: 1,
          }
        )
      ).toThrow(/Annual service/i);
    } finally {
      db.prepare(
        "DELETE FROM equipment_availability WHERE equipment_id = ? AND blocked_date = '2029-11-11'"
      ).run(ownerEquip.id);
    }

    expect(() => getBookingById(999999, { id: farmerId, role: "farmer" })).toThrow(/not found/i);
    expect(() => updateBookingStatus(999999, { id: adminId, role: "admin" }, "Cancelled")).toThrow(
      /not found/i
    );
  });

  it("handles admin service edge paths (reject verification, flag equipment, user toggle, 404s)", () => {
    expect(() => reviewOwnerVerification(999999, adminId, "rejected")).toThrow(/not found/i);
    expect(() => resolveReport(999999, "dismissed", false)).toThrow(/not found/i);
    expect(() => setUserActiveStatus(999999, adminId, false)).toThrow(/not found/i);
    expect(() => setEquipmentModerationStatus(999999, "paused")).toThrow(/not found/i);

    const verRow = db
      .prepare("SELECT owner_user_id, status FROM owner_verification LIMIT 1")
      .get() as {
      owner_user_id: number;
      status: string;
    };
    const rejected = reviewOwnerVerification(verRow.owner_user_id, adminId, "rejected");
    expect(rejected.verification_status).toBe("rejected");
    // Restore previous decision
    reviewOwnerVerification(
      verRow.owner_user_id,
      adminId,
      verRow.status === "rejected" ? "rejected" : "approved"
    );

    // Flag equipment via report resolution and restore equipment status
    const repRow = db.prepare("SELECT id, equipment_id, status FROM reports LIMIT 1").get() as {
      id: number;
      equipment_id: number;
      status: string;
    };
    const eqPrev = db
      .prepare("SELECT status FROM equipment WHERE id = ?")
      .get(repRow.equipment_id) as { status: string };
    resolveReport(repRow.id, "resolved", true);
    const eqAfter = db
      .prepare("SELECT status FROM equipment WHERE id = ?")
      .get(repRow.equipment_id) as { status: string };
    expect(eqAfter.status).toBe("flagged");
    setEquipmentModerationStatus(
      repRow.equipment_id,
      (eqPrev.status as "active" | "paused" | "flagged") || "active"
    );
    resolveReport(repRow.id, (repRow.status as "open" | "resolved" | "dismissed") || "open", false);

    // Deactivate & reactivate non-admin user
    setUserActiveStatus(farmerId, adminId, false);
    const deactivated = db.prepare("SELECT is_active FROM users WHERE id = ?").get(farmerId) as {
      is_active: number;
    };
    expect(deactivated.is_active).toBe(0);
    setUserActiveStatus(farmerId, adminId, true);
  });

  it("handles ZodError, malformed JSON SyntaxError, 404, and generic 500 errors cleanly", () => {
    const mockRes = () => {
      const json = vi.fn();
      const status = vi.fn(() => ({ json }));
      return { res: { status, json } as unknown as Response, status, json };
    };

    const next = vi.fn() as NextFunction;
    const req = { method: "GET", originalUrl: "/api/does-not-exist" } as Request;

    const r404 = mockRes();
    notFoundHandler(req, r404.res);
    expect(r404.status).toHaveBeenCalledWith(404);

    const zodRes = mockRes();
    errorHandler(
      new ZodError([{ code: "custom", message: "Bad field", path: ["name"] }]),
      req,
      zodRes.res,
      next
    );
    expect(zodRes.status).toHaveBeenCalledWith(400);

    const syntaxErr = Object.assign(new SyntaxError("Unexpected token"), { body: "{bad" });
    const jsonRes = mockRes();
    errorHandler(syntaxErr, req, jsonRes.res, next);
    expect(jsonRes.status).toHaveBeenCalledWith(400);

    const genericRes = mockRes();
    errorHandler(new Error("Boom"), req, genericRes.res, next);
    expect(genericRes.status).toHaveBeenCalledWith(500);

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodRes = mockRes();
      errorHandler("unknown", req, prodRes.res, next);
      expect(prodRes.status).toHaveBeenCalledWith(500);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    // Ensure farmerToken variable exercised for route check
    expect(farmerToken.length).toBeGreaterThan(10);
  });
});
