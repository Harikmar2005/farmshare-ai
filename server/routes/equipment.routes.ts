import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Router } from "express";
import multer from "multer";
import { db, DISTRICT_COORDS, haversineKm } from "../db.ts";
import { requireAuth, requireRole, optionalAuth, type AuthenticatedRequest } from "../auth.ts";
import { AppError, asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import { detectImageSignature } from "../middleware/security.ts";
import {
  createEquipmentSchema,
  updateEquipmentSchema,
  availabilitySchema,
} from "../validation/schemas.ts";
import type { EquipmentQueryRow } from "../types.ts";

const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME[file.mimetype] || ".jpg";
      cb(null, `equip_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error("Only JPEG, PNG, and WebP images up to 5 MB are allowed."));
    }
  },
});

export function createEquipmentRouter(): Router {
  const router = Router();

  router.get(
    "/categories",
    asyncHandler((_req, res) => {
      const categories = db
        .prepare(
          `SELECT c.*, COUNT(e.id) AS equipment_count
           FROM equipment_categories c
           LEFT JOIN equipment e ON e.category_id = c.id AND e.status = 'active'
           GROUP BY c.id
           ORDER BY c.id`
        )
        .all();
      res.json({ categories });
    })
  );

  router.get(
    "/equipment",
    optionalAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const search = String(req.query.search || "").trim().toLowerCase();
      const category = String(req.query.category || "").trim();
      const district = String(req.query.district || "").trim();
      const maxPrice = Number(req.query.maxPrice || 0);
      const availableOnly = req.query.availableOnly === "true";
      const nearDistrict = String(req.query.nearDistrict || district || "Thanjavur");
      const sort = String(req.query.sort || "distance");

      const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
      const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit || 50))));
      const offset = (page - 1) * limit;

      const refCoord = DISTRICT_COORDS[nearDistrict] || DISTRICT_COORDS.Thanjavur;

      const conditions: string[] = ["e.status = 'active'", "u.is_active = 1"];
      const params: unknown[] = [];

      if (category && category !== "all") {
        conditions.push("(c.slug = ? OR CAST(e.category_id AS TEXT) = ?)");
        params.push(category, category);
      }
      if (district && district !== "All") {
        conditions.push("LOWER(e.district) = LOWER(?)");
        params.push(district);
      }
      if (maxPrice > 0) {
        conditions.push("e.price_per_hour <= ?");
        params.push(maxPrice);
      }
      if (availableOnly) {
        conditions.push("e.is_available = 1");
      }
      if (search) {
        const likeTerm = `%${search}%`;
        conditions.push(
          `(LOWER(e.name) LIKE ? OR LOWER(e.tamil_name) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(e.district) LIKE ? OR LOWER(e.town) LIKE ? OR LOWER(e.village) LIKE ? OR LOWER(e.suitable_crops_json) LIKE ?)`
        );
        params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
      }

      const whereSql = conditions.join(" AND ");

      const countRow = db
        .prepare(
          `SELECT COUNT(*) AS total
           FROM equipment e
           JOIN equipment_categories c ON c.id = e.category_id
           JOIN users u ON u.id = e.owner_id
           WHERE ${whereSql}`
        )
        .get(...params) as { total: number };

      let orderSql = "distance_km ASC, e.id ASC";
      if (sort === "price_asc") {
        orderSql = "e.price_per_hour ASC, distance_km ASC";
      } else if (sort === "price_desc") {
        orderSql = "e.price_per_hour DESC, distance_km ASC";
      } else if (sort === "rating") {
        orderSql = "rating_avg DESC, distance_km ASC";
      }

      const rows = db
        .prepare(
          `SELECT e.*, c.name AS category_name, c.slug AS category_slug, c.tamil_name AS category_tamil_name,
                  u.full_name AS owner_name, u.phone AS owner_phone,
                  COALESCE(op.business_name, u.full_name) AS business_name,
                  COALESCE(op.verification_status, 'pending') AS verification_status,
                  COALESCE(op.rating_avg, 4.7) AS rating_avg,
                  COALESCE(op.total_reviews, 0) AS total_reviews,
                  haversine_km(?, ?, e.latitude, e.longitude) AS distance_km
           FROM equipment e
           JOIN equipment_categories c ON c.id = e.category_id
           JOIN users u ON u.id = e.owner_id
           LEFT JOIN owner_profiles op ON op.user_id = e.owner_id
           WHERE ${whereSql}
           ORDER BY ${orderSql}
           LIMIT ? OFFSET ?`
        )
        .all(refCoord.lat, refCoord.lng, ...params, limit, offset) as Array<
        EquipmentQueryRow & { distance_km: number }
      >;

      const items = rows.map((row) => ({
        ...row,
        specifications: JSON.parse(row.specifications_json || "{}") as Record<string, string>,
        suitable_crops: JSON.parse(row.suitable_crops_json || "[]") as string[],
        suitable_activities: JSON.parse(row.suitable_activities_json || "[]") as string[],
        distance_km: Number(row.distance_km),
        is_available: Boolean(row.is_available),
        is_demo: Boolean(row.is_demo),
      }));

      const total = countRow.total;
      const totalPages = Math.max(1, Math.ceil(total / limit));

      res.json({
        equipment: items,
        districts: Object.keys(DISTRICT_COORDS),
        pagination: { page, limit, total, totalPages },
      });
    })
  );

  router.get(
    "/equipment/:id",
    optionalAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, "Invalid equipment ID.", "INVALID_ID");
      }

      const row = db
        .prepare(
          `SELECT e.*, c.name AS category_name, c.slug AS category_slug, c.tamil_name AS category_tamil_name,
                  u.full_name AS owner_name, u.phone AS owner_phone, u.is_active AS owner_is_active,
                  COALESCE(op.business_name, u.full_name) AS business_name,
                  COALESCE(op.verification_status, 'pending') AS verification_status,
                  COALESCE(op.rating_avg, 4.7) AS rating_avg,
                  COALESCE(op.total_reviews, 0) AS total_reviews
           FROM equipment e
           JOIN equipment_categories c ON c.id = e.category_id
           JOIN users u ON u.id = e.owner_id
           LEFT JOIN owner_profiles op ON op.user_id = e.owner_id
           WHERE e.id = ?`
        )
        .get(id) as (EquipmentQueryRow & { owner_is_active: number }) | undefined;

      if (!row) {
        throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
      }

      const canInspectHidden =
        req.user?.role === "admin" || (req.user?.id && req.user.id === row.owner_id);
      if ((row.status !== "active" || !row.owner_is_active) && !canInspectHidden) {
        throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
      }

      const blockedDates = db
        .prepare("SELECT blocked_date, reason FROM equipment_availability WHERE equipment_id = ?")
        .all(id) as Array<{ blocked_date: string; reason: string }>;

      const bookedDates = db
        .prepare(
          `SELECT booking_date, status FROM bookings
           WHERE equipment_id = ? AND status IN ('Pending', 'Accepted')`
        )
        .all(id) as Array<{ booking_date: string; status: string }>;

      const reviews = db
        .prepare(
          `SELECT r.*, u.full_name AS farmer_name
           FROM reviews r
           JOIN users u ON u.id = r.farmer_id
           WHERE r.equipment_id = ?
           ORDER BY r.created_at DESC`
        )
        .all(id);

      res.json({
        equipment: {
          ...row,
          specifications: JSON.parse(row.specifications_json || "{}") as Record<string, string>,
          suitable_crops: JSON.parse(row.suitable_crops_json || "[]") as string[],
          suitable_activities: JSON.parse(row.suitable_activities_json || "[]") as string[],
          is_available: Boolean(row.is_available),
          is_demo: Boolean(row.is_demo),
        },
        blocked_dates: blockedDates,
        booked_dates: bookedDates,
        reviews,
      });
    })
  );

  router.post("/upload", requireAuth, requireRole("owner", "admin"), (req, res, next) => {
    upload.single("image")(req, res, (err) => {
      if (err) {
        next(new AppError(400, err.message || "File upload failed.", "UPLOAD_ERROR"));
        return;
      }
      if (!req.file) {
        next(new AppError(400, "No image file provided.", "NO_FILE"));
        return;
      }

      const resolved = path.resolve(UPLOADS_DIR, req.file.filename);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        next(new AppError(400, "Invalid file path.", "INVALID_PATH"));
        return;
      }

      // Inspect actual binary file signature (magic bytes) to prevent spoofed MIME uploads
      const fileHeader = fs.readFileSync(resolved).subarray(0, 16);
      const detected = detectImageSignature(fileHeader);
      if (!detected) {
        fs.unlinkSync(resolved);
        next(
          new AppError(
            400,
            "Uploaded file content does not match a valid JPEG, PNG, or WebP image.",
            "INVALID_FILE_CONTENT"
          )
        );
        return;
      }

      res.status(201).json({ image_url: `/uploads/${req.file.filename}`, format: detected });
    });
  });

  router.post(
    "/equipment",
    requireAuth,
    requireRole("owner", "admin"),
    validateBody(createEquipmentSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const {
        category_id,
        name,
        tamil_name,
        description,
        image_url,
        price_per_hour,
        price_per_day,
        village,
        town,
        district,
        condition,
        specifications,
        suitable_crops,
        suitable_activities,
      } = req.body;

      const catExists = db.prepare("SELECT id FROM equipment_categories WHERE id = ?").get(category_id);
      if (!catExists) {
        throw new AppError(400, "Invalid equipment category ID.", "INVALID_CATEGORY");
      }

      const coords = DISTRICT_COORDS[district] || DISTRICT_COORDS.Thanjavur;
      const safeImg =
        typeof image_url === "string" &&
        (image_url.startsWith("/src/assets/") || image_url.startsWith("/uploads/"))
          ? image_url
          : "/src/assets/images/equip_tractor_rotavator_1796303237658.jpg";

      const info = db
        .prepare(
          `INSERT INTO equipment (
            owner_id, category_id, name, tamil_name, description, image_url, image_kind,
            price_per_hour, price_per_day, village, town, district, latitude, longitude,
            condition, specifications_json, suitable_crops_json, suitable_activities_json,
            is_available, status, is_demo
          ) VALUES (?, ?, ?, ?, ?, ?, 'photo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', 0)`
        )
        .run(
          req.user!.id,
          category_id,
          name,
          tamil_name || name,
          description,
          safeImg,
          price_per_hour,
          price_per_day,
          village || district,
          town || district,
          district,
          coords.lat,
          coords.lng,
          condition,
          JSON.stringify(specifications || {}),
          JSON.stringify(suitable_crops || ["Paddy"]),
          JSON.stringify(suitable_activities || ["General farming"])
        );

      res.status(201).json({ id: Number(info.lastInsertRowid) });
    })
  );

  router.put(
    "/equipment/:id",
    requireAuth,
    requireRole("owner", "admin"),
    validateBody(updateEquipmentSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, "Invalid equipment ID.", "INVALID_ID");
      }
      const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
        | { owner_id: number }
        | undefined;

      if (!existing) {
        throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
      }
      if (existing.owner_id !== req.user!.id && req.user!.role !== "admin") {
        throw new AppError(403, "You can only edit your own equipment listings.", "FORBIDDEN");
      }

      const {
        name,
        description,
        price_per_hour,
        price_per_day,
        condition,
        is_available,
        district,
        town,
        village,
      } = req.body;

      const coords = district ? DISTRICT_COORDS[district] : undefined;

      db.prepare(
        `UPDATE equipment
         SET name = COALESCE(?, name),
             description = COALESCE(?, description),
             price_per_hour = COALESCE(?, price_per_hour),
             price_per_day = COALESCE(?, price_per_day),
             condition = COALESCE(?, condition),
             is_available = COALESCE(?, is_available),
             district = COALESCE(?, district),
             town = COALESCE(?, town),
             village = COALESCE(?, village),
             latitude = COALESCE(?, latitude),
             longitude = COALESCE(?, longitude)
         WHERE id = ?`
      ).run(
        name ?? null,
        description ?? null,
        price_per_hour ?? null,
        price_per_day ?? null,
        condition ?? null,
        is_available !== undefined ? (is_available ? 1 : 0) : null,
        district ?? null,
        town ?? null,
        village ?? null,
        coords?.lat ?? null,
        coords?.lng ?? null,
        id
      );

      res.json({ ok: true });
    })
  );

  router.delete(
    "/equipment/:id",
    requireAuth,
    requireRole("owner", "admin"),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, "Invalid equipment ID.", "INVALID_ID");
      }
      const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
        | { owner_id: number }
        | undefined;
      if (!existing) {
        throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
      }
      if (existing.owner_id !== req.user!.id && req.user!.role !== "admin") {
        throw new AppError(403, "You can only delete your own listings.", "FORBIDDEN");
      }
      db.prepare("DELETE FROM equipment WHERE id = ?").run(id);
      res.json({ ok: true });
    })
  );

  router.post(
    "/equipment/:id/availability",
    requireAuth,
    requireRole("owner", "admin"),
    validateBody(availabilitySchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, "Invalid equipment ID.", "INVALID_ID");
      }
      const { blocked_date, reason, unblock } = req.body;
      const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
        | { owner_id: number }
        | undefined;

      if (!existing) {
        throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
      }
      if (existing.owner_id !== req.user!.id && req.user!.role !== "admin") {
        throw new AppError(403, "Unauthorized availability change.", "FORBIDDEN");
      }

      if (unblock) {
        db.prepare("DELETE FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?").run(
          id,
          blocked_date
        );
      } else {
        db.prepare(
          `INSERT OR REPLACE INTO equipment_availability (equipment_id, blocked_date, reason)
           VALUES (?, ?, ?)`
        ).run(id, blocked_date, reason || "Reserved by owner");
      }
      res.json({ ok: true });
    })
  );

  return router;
}
