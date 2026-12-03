import crypto from "crypto";
import fs from "fs";
import path from "path";
import express from "express";
import multer from "multer";
import { db, DISTRICT_COORDS, haversineKm } from "./db.ts";
import {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  requireRole,
  optionalAuth,
  type AuthenticatedRequest,
} from "./auth.ts";
import {
  recommendEquipment,
  getActivityPlan,
  processFarmVoiceQuery,
} from "./ai.ts";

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
      const safeName = `equip_${crypto.randomUUID()}${ext}`;
      cb(null, safeName);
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

function buildUserResponse(userId: number) {
  const user = db
    .prepare(
      `SELECT id, full_name, email, phone, role, language_pref, is_demo, is_active, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;
  if (!user) return null;

  let profile: Record<string, unknown> | undefined;
  if (user.role === "farmer") {
    profile = db
      .prepare(`SELECT * FROM farmer_profiles WHERE user_id = ?`)
      .get(userId) as Record<string, unknown> | undefined;
  } else if (user.role === "owner") {
    profile = db
      .prepare(`SELECT * FROM owner_profiles WHERE user_id = ?`)
      .get(userId) as Record<string, unknown> | undefined;
  }
  return { ...user, profile: profile || null };
}

export function createApiRouter() {
  const router = express.Router();

  router.get("/health", (_req, res) => {
    res.json({ ok: true, service: "FarmShare AI API" });
  });

  // --- AUTHENTICATION ---
  router.get("/auth/demo-accounts", (_req, res) => {
    const users = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.role, u.is_demo,
                fp.district AS farmer_district, fp.primary_crops, fp.farm_size_acres,
                op.business_name, op.district AS owner_district, op.verification_status
         FROM users u
         LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
         LEFT JOIN owner_profiles op ON op.user_id = u.id
         WHERE u.is_demo = 1 AND u.is_active = 1
         ORDER BY u.role, u.id`
      )
      .all();
    res.json({ accounts: users });
  });

  router.post("/auth/register", (req, res) => {
    const {
      full_name,
      email,
      phone,
      password,
      role,
      district,
      town,
      village,
      farm_size_acres,
      primary_crops,
      business_name,
    } = req.body || {};

    if (!full_name || !email || !phone || !password || !role) {
      res.status(400).json({ error: "Full name, email, phone, password, and role are required." });
      return;
    }
    if (role !== "farmer" && role !== "owner") {
      res.status(400).json({ error: "Self-registration is available for farmer or owner roles." });
      return;
    }
    if (typeof password !== "string" || password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    const chosenDistrict = String(district || "Thanjavur");
    const coords = DISTRICT_COORDS[chosenDistrict] || DISTRICT_COORDS.Thanjavur;
    const hash = hashPassword(password);

    const createTx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO users (full_name, email, phone, password_hash, role, language_pref, is_demo)
           VALUES (?, ?, ?, ?, ?, 'en', 0)`
        )
        .run(String(full_name).trim(), normalizedEmail, String(phone).trim(), hash, role);
      const userId = Number(info.lastInsertRowid);

      if (role === "farmer") {
        db.prepare(
          `INSERT INTO farmer_profiles (user_id, village, town, district, latitude, longitude, farm_size_acres, primary_crops)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          userId,
          String(village || chosenDistrict).trim(),
          String(town || chosenDistrict).trim(),
          chosenDistrict,
          coords.lat,
          coords.lng,
          Math.max(0.5, Number(farm_size_acres) || 2),
          String(primary_crops || "Paddy").trim()
        );
      } else {
        const biz = String(business_name || `${full_name} Agro Rentals`).trim();
        db.prepare(
          `INSERT INTO owner_profiles (user_id, business_name, village, town, district, latitude, longitude, verification_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
        ).run(
          userId,
          biz,
          String(village || chosenDistrict).trim(),
          String(town || chosenDistrict).trim(),
          chosenDistrict,
          coords.lat,
          coords.lng
        );
        db.prepare(
          `INSERT INTO owner_verification (owner_user_id, document_ref, notes, status)
           VALUES (?, ?, 'Pending admin verification', 'pending')`
        ).run(userId, `REG-${userId}-${Date.now().toString().slice(-4)}`);
      }
      return userId;
    });

    const newUserId = createTx();
    const userObj = buildUserResponse(newUserId);
    const token = signToken({
      id: newUserId,
      email: normalizedEmail,
      role,
      full_name: String(full_name).trim(),
    });
    res.status(201).json({ token, user: userObj });
  });

  router.post("/auth/login", (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const row = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(normalizedEmail) as
      | {
          id: number;
          email: string;
          role: "farmer" | "owner" | "admin";
          full_name: string;
          password_hash: string;
          is_active: number;
        }
      | undefined;

    if (!row || !verifyPassword(String(password), row.password_hash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    if (!row.is_active) {
      res.status(403).json({ error: "Account is currently deactivated. Contact admin." });
      return;
    }

    const token = signToken({
      id: row.id,
      email: row.email,
      role: row.role,
      full_name: row.full_name,
    });
    res.json({ token, user: buildUserResponse(row.id) });
  });

  router.post("/auth/demo-login", (req, res) => {
    const { userId } = req.body || {};
    const row = db
      .prepare("SELECT id, email, role, full_name, is_demo, is_active FROM users WHERE id = ? AND is_demo = 1")
      .get(Number(userId)) as
      | {
          id: number;
          email: string;
          role: "farmer" | "owner" | "admin";
          full_name: string;
          is_demo: number;
          is_active: number;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: "Demo account not found." });
      return;
    }
    if (!row.is_active) {
      res.status(403).json({ error: "Account deactivated." });
      return;
    }

    const token = signToken({
      id: row.id,
      email: row.email,
      role: row.role,
      full_name: row.full_name,
    });
    res.json({ token, user: buildUserResponse(row.id) });
  });

  router.get("/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    const userObj = buildUserResponse(req.user!.id);
    if (!userObj) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    res.json({ user: userObj });
  });

  router.put("/auth/profile", requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const role = req.user!.role;
    const { full_name, phone, district, town, village, farm_size_acres, primary_crops, business_name } =
      req.body || {};

    if (full_name || phone) {
      db.prepare(
        `UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?`
      ).run(full_name || null, phone || null, userId);
    }

    const chosenDistrict = district ? String(district) : undefined;
    const coords = chosenDistrict ? DISTRICT_COORDS[chosenDistrict] : undefined;

    if (role === "farmer") {
      db.prepare(
        `UPDATE farmer_profiles
         SET village = COALESCE(?, village),
             town = COALESCE(?, town),
             district = COALESCE(?, district),
             latitude = COALESCE(?, latitude),
             longitude = COALESCE(?, longitude),
             farm_size_acres = COALESCE(?, farm_size_acres),
             primary_crops = COALESCE(?, primary_crops)
         WHERE user_id = ?`
      ).run(
        village || null,
        town || null,
        chosenDistrict || null,
        coords?.lat ?? null,
        coords?.lng ?? null,
        farm_size_acres ? Number(farm_size_acres) : null,
        primary_crops || null,
        userId
      );
    } else if (role === "owner") {
      db.prepare(
        `UPDATE owner_profiles
         SET business_name = COALESCE(?, business_name),
             village = COALESCE(?, village),
             town = COALESCE(?, town),
             district = COALESCE(?, district),
             latitude = COALESCE(?, latitude),
             longitude = COALESCE(?, longitude)
         WHERE user_id = ?`
      ).run(
        business_name || null,
        village || null,
        town || null,
        chosenDistrict || null,
        coords?.lat ?? null,
        coords?.lng ?? null,
        userId
      );
    }

    res.json({ user: buildUserResponse(userId) });
  });

  // --- CATEGORIES & EQUIPMENT ---
  router.get("/categories", (_req, res) => {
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
  });

  router.get("/equipment", optionalAuth, (req: AuthenticatedRequest, res) => {
    const search = String(req.query.search || "").trim().toLowerCase();
    const category = String(req.query.category || "").trim();
    const district = String(req.query.district || "").trim();
    const maxPrice = Number(req.query.maxPrice || 0);
    const availableOnly = req.query.availableOnly === "true";
    const nearDistrict = String(req.query.nearDistrict || district || "Thanjavur");
    const sort = String(req.query.sort || "distance");

    const refCoord = DISTRICT_COORDS[nearDistrict] || DISTRICT_COORDS.Thanjavur;

    interface EquipmentQueryRow {
      id: number;
      owner_id: number;
      category_id: number;
      category_name: string;
      category_slug: string;
      category_tamil_name: string;
      name: string;
      tamil_name: string;
      description: string;
      image_url: string;
      image_kind: string;
      price_per_hour: number;
      price_per_day: number;
      village: string;
      town: string;
      district: string;
      latitude: number;
      longitude: number;
      condition: string;
      specifications_json: string;
      suitable_crops_json: string;
      suitable_activities_json: string;
      is_available: number;
      status: string;
      is_demo: number;
      owner_name: string;
      owner_phone: string;
      business_name: string;
      verification_status: string;
      rating_avg: number;
      total_reviews: number;
    }

    const rows = db
      .prepare(
        `SELECT e.*, c.name AS category_name, c.slug AS category_slug, c.tamil_name AS category_tamil_name,
                u.full_name AS owner_name, u.phone AS owner_phone,
                COALESCE(op.business_name, u.full_name) AS business_name,
                COALESCE(op.verification_status, 'pending') AS verification_status,
                COALESCE(op.rating_avg, 4.7) AS rating_avg,
                COALESCE(op.total_reviews, 0) AS total_reviews
         FROM equipment e
         JOIN equipment_categories c ON c.id = e.category_id
         JOIN users u ON u.id = e.owner_id
         LEFT JOIN owner_profiles op ON op.user_id = e.owner_id
         WHERE e.status = 'active' AND u.is_active = 1`
      )
      .all() as EquipmentQueryRow[];

    let items = rows.map((row) => {
      const distance_km = haversineKm(
        refCoord.lat,
        refCoord.lng,
        Number(row.latitude),
        Number(row.longitude)
      );
      return {
        ...row,
        specifications: JSON.parse(String(row.specifications_json || "{}")) as Record<string, string>,
        suitable_crops: JSON.parse(String(row.suitable_crops_json || "[]")) as string[],
        suitable_activities: JSON.parse(String(row.suitable_activities_json || "[]")) as string[],
        distance_km,
        is_available: Boolean(row.is_available),
        is_demo: Boolean(row.is_demo),
      };
    });

    if (search) {
      items = items.filter((it) => {
        const blob = `${it.name} ${it.tamil_name} ${it.description} ${it.category_name} ${it.district} ${it.town} ${it.village} ${it.suitable_crops.join(" ")}`.toLowerCase();
        return blob.includes(search);
      });
    }
    if (category && category !== "all") {
      items = items.filter(
        (it) => it.category_slug === category || String(it.category_id) === category
      );
    }
    if (district && district !== "All") {
      items = items.filter((it) => it.district.toLowerCase() === district.toLowerCase());
    }
    if (maxPrice > 0) {
      items = items.filter((it) => it.price_per_hour <= maxPrice);
    }
    if (availableOnly) {
      items = items.filter((it) => it.is_available);
    }

    if (sort === "price_asc") {
      items.sort((a, b) => a.price_per_hour - b.price_per_hour);
    } else if (sort === "price_desc") {
      items.sort((a, b) => b.price_per_hour - a.price_per_hour);
    } else if (sort === "rating") {
      items.sort((a, b) => b.rating_avg - a.rating_avg);
    } else {
      items.sort((a, b) => a.distance_km - b.distance_km);
    }

    res.json({ equipment: items, districts: Object.keys(DISTRICT_COORDS) });
  });

  router.get("/equipment/:id", (req, res) => {
    const id = Number(req.params.id);
    const row = db
      .prepare(
        `SELECT e.*, c.name AS category_name, c.slug AS category_slug, c.tamil_name AS category_tamil_name,
                u.full_name AS owner_name, u.phone AS owner_phone,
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
      .get(id) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: "Equipment not found." });
      return;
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
        specifications: JSON.parse(String(row.specifications_json || "{}")),
        suitable_crops: JSON.parse(String(row.suitable_crops_json || "[]")),
        suitable_activities: JSON.parse(String(row.suitable_activities_json || "[]")),
        is_available: Boolean(row.is_available),
        is_demo: Boolean(row.is_demo),
      },
      blocked_dates: blockedDates,
      booked_dates: bookedDates,
      reviews,
    });
  });

  router.post(
    "/upload",
    requireAuth,
    requireRole("owner", "admin"),
    (req, res) => {
      upload.single("image")(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err.message || "File upload failed." });
          return;
        }
        if (!req.file) {
          res.status(400).json({ error: "No image file provided." });
          return;
        }
        const resolved = path.resolve(UPLOADS_DIR, req.file.filename);
        if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: "Invalid file path." });
          return;
        }
        res.status(201).json({ image_url: `/uploads/${req.file.filename}` });
      });
    }
  );

  router.post("/equipment", requireAuth, requireRole("owner", "admin"), (req: AuthenticatedRequest, res) => {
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
    } = req.body || {};

    if (!category_id || !name || !description || !price_per_hour || !price_per_day || !district) {
      res.status(400).json({ error: "Missing required equipment fields." });
      return;
    }

    const dist = String(district);
    const coords = DISTRICT_COORDS[dist] || DISTRICT_COORDS.Thanjavur;
    const safeImg =
      typeof image_url === "string" && (image_url.startsWith("/src/assets/") || image_url.startsWith("/uploads/"))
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
        Number(category_id),
        String(name).trim(),
        String(tamil_name || name).trim(),
        String(description).trim(),
        safeImg,
        Math.max(50, Number(price_per_hour)),
        Math.max(200, Number(price_per_day)),
        String(village || dist).trim(),
        String(town || dist).trim(),
        dist,
        coords.lat,
        coords.lng,
        condition === "Good" || condition === "Fair" ? condition : "Excellent",
        JSON.stringify(specifications || {}),
        JSON.stringify(Array.isArray(suitable_crops) ? suitable_crops : ["Paddy"]),
        JSON.stringify(Array.isArray(suitable_activities) ? suitable_activities : ["General farming"])
      );

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.put("/equipment/:id", requireAuth, requireRole("owner", "admin"), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM equipment WHERE id = ?").get(id) as
      | { owner_id: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: "Equipment not found." });
      return;
    }
    if (existing.owner_id !== req.user!.id && req.user!.role !== "admin") {
      res.status(403).json({ error: "You can only edit your own equipment listings." });
      return;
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
    } = req.body || {};

    const dist = district ? String(district) : null;
    const coords = dist ? DISTRICT_COORDS[dist] : null;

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
      price_per_hour !== undefined ? Number(price_per_hour) : null,
      price_per_day !== undefined ? Number(price_per_day) : null,
      condition ?? null,
      is_available !== undefined ? (is_available ? 1 : 0) : null,
      dist,
      town ?? null,
      village ?? null,
      coords?.lat ?? null,
      coords?.lng ?? null,
      id
    );

    res.json({ ok: true });
  });

  router.delete("/equipment/:id", requireAuth, requireRole("owner", "admin"), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
      | { owner_id: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: "Equipment not found." });
      return;
    }
    if (existing.owner_id !== req.user!.id && req.user!.role !== "admin") {
      res.status(403).json({ error: "You can only delete your own listings." });
      return;
    }
    db.prepare("DELETE FROM equipment WHERE id = ?").run(id);
    res.json({ ok: true });
  });

  router.post(
    "/equipment/:id/availability",
    requireAuth,
    requireRole("owner", "admin"),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const { blocked_date, reason, unblock } = req.body || {};
      const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
        | { owner_id: number }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: "Equipment not found." });
        return;
      }
      if (existing.owner_id !== req.user!.id && req.user!.role !== "admin") {
        res.status(403).json({ error: "Unauthorized availability change." });
        return;
      }
      if (!blocked_date) {
        res.status(400).json({ error: "Date is required." });
        return;
      }
      if (unblock) {
        db.prepare("DELETE FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?").run(
          id,
          String(blocked_date)
        );
      } else {
        db.prepare(
          `INSERT OR REPLACE INTO equipment_availability (equipment_id, blocked_date, reason)
           VALUES (?, ?, ?)`
        ).run(id, String(blocked_date), String(reason || "Reserved by owner"));
      }
      res.json({ ok: true });
    }
  );

  // --- BOOKINGS & CONFLICT PREVENTION ---
  router.get("/bookings", requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    let where = "1=1";
    const params: unknown[] = [];

    if (user.role === "farmer") {
      where = "b.farmer_id = ?";
      params.push(user.id);
    } else if (user.role === "owner") {
      where = "b.owner_id = ?";
      params.push(user.id);
    }

    const bookings = db
      .prepare(
        `SELECT b.*, e.name AS equipment_name, e.tamil_name AS equipment_tamil_name,
                e.image_url, e.district, e.town,
                f.full_name AS farmer_name, f.phone AS farmer_phone,
                o.full_name AS owner_name,
                COALESCE(op.business_name, o.full_name) AS owner_business,
                (SELECT COUNT(*) FROM reviews r WHERE r.booking_id = b.id) AS has_review
         FROM bookings b
         JOIN equipment e ON e.id = b.equipment_id
         JOIN users f ON f.id = b.farmer_id
         JOIN users o ON o.id = b.owner_id
         LEFT JOIN owner_profiles op ON op.user_id = b.owner_id
         WHERE ${where}
         ORDER BY b.created_at DESC, b.id DESC`
      )
      .all(...params);

    res.json({ bookings });
  });

  router.post("/bookings", requireAuth, requireRole("farmer", "admin"), (req: AuthenticatedRequest, res) => {
    const { equipment_id, booking_date, duration_type, duration_value, notes } = req.body || {};

    if (!equipment_id || !booking_date || !duration_type || !duration_value) {
      res.status(400).json({ error: "Equipment, date, duration type, and duration are required." });
      return;
    }
    if (duration_type !== "hours" && duration_type !== "days") {
      res.status(400).json({ error: "Duration type must be hours or days." });
      return;
    }
    const durVal = Math.max(1, Math.min(30, Math.floor(Number(duration_value))));
    const dateStr = String(booking_date).slice(0, 10);

    const equip = db
      .prepare("SELECT * FROM equipment WHERE id = ? AND status = 'active'")
      .get(Number(equipment_id)) as
      | {
          id: number;
          owner_id: number;
          name: string;
          price_per_hour: number;
          price_per_day: number;
          is_available: number;
        }
      | undefined;

    if (!equip) {
      res.status(404).json({ error: "Equipment listing not found or inactive." });
      return;
    }
    if (!equip.is_available) {
      res.status(409).json({ error: "This equipment is currently paused by its owner." });
      return;
    }

    const createBookingTx = db.transaction(() => {
      const blocked = db
        .prepare("SELECT reason FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?")
        .get(equip.id, dateStr) as { reason: string } | undefined;
      if (blocked) {
        return { conflict: `Date ${dateStr} is unavailable (${blocked.reason}).` };
      }

      const overlap = db
        .prepare(
          `SELECT id, status FROM bookings
           WHERE equipment_id = ? AND booking_date = ? AND status IN ('Pending', 'Accepted')`
        )
        .get(equip.id, dateStr) as { id: number; status: string } | undefined;
      if (overlap) {
        return {
          conflict: `Date ${dateStr} already has an active ${overlap.status.toLowerCase()} booking for this equipment.`,
        };
      }

      const total_price =
        duration_type === "hours"
          ? Math.round(equip.price_per_hour * durVal)
          : Math.round(equip.price_per_day * durVal);

      const info = db
        .prepare(
          `INSERT INTO bookings (equipment_id, farmer_id, owner_id, booking_date, duration_type, duration_value, total_price, notes, status, is_simulated)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 1)`
        )
        .run(
          equip.id,
          req.user!.id,
          equip.owner_id,
          dateStr,
          duration_type,
          durVal,
          total_price,
          String(notes || "").trim()
        );

      db.prepare(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES (?, 'New Booking Request', ?, 'booking')`
      ).run(
        equip.owner_id,
        `${req.user!.full_name} requested ${equip.name} for ${dateStr} (${durVal} ${duration_type}).`
      );

      return { id: Number(info.lastInsertRowid), total_price };
    });

    const outcome = createBookingTx();
    if ("conflict" in outcome) {
      res.status(409).json({ error: outcome.conflict });
      return;
    }

    res.status(201).json({
      id: outcome.id,
      total_price: outcome.total_price,
      status: "Pending",
      is_simulated: true,
    });
  });

  router.patch("/bookings/:id/status", requireAuth, (req: AuthenticatedRequest, res) => {
    const bookingId = Number(req.params.id);
    const { status } = req.body || {};
    const validStatuses = ["Pending", "Accepted", "Rejected", "Completed", "Cancelled"];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: "Invalid booking status." });
      return;
    }

    const booking = db
      .prepare(
        `SELECT b.*, e.name AS equipment_name
         FROM bookings b JOIN equipment e ON e.id = b.equipment_id
         WHERE b.id = ?`
      )
      .get(bookingId) as
      | {
          id: number;
          farmer_id: number;
          owner_id: number;
          equipment_id: number;
          booking_date: string;
          status: string;
          equipment_name: string;
        }
      | undefined;

    if (!booking) {
      res.status(404).json({ error: "Booking not found." });
      return;
    }

    const user = req.user!;
    const isOwner = user.role === "owner" && booking.owner_id === user.id;
    const isFarmer = user.role === "farmer" && booking.farmer_id === user.id;
    const isAdmin = user.role === "admin";

    if (!isOwner && !isFarmer && !isAdmin) {
      res.status(403).json({ error: "You are not authorized to modify this booking." });
      return;
    }

    if (isFarmer && status !== "Cancelled") {
      res.status(403).json({ error: "Farmers can only cancel their own bookings." });
      return;
    }
    if (isOwner && !["Accepted", "Rejected", "Completed"].includes(status)) {
      res.status(403).json({ error: "Owners can accept, reject, or complete bookings." });
      return;
    }

    db.prepare("UPDATE bookings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      status,
      bookingId
    );

    const targetNotifUser = isFarmer ? booking.owner_id : booking.farmer_id;
    db.prepare(
      `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'booking')`
    ).run(
      targetNotifUser,
      `Booking ${status}`,
      `${booking.equipment_name} booking for ${booking.booking_date} is now ${status}.`
    );

    res.json({ ok: true, status });
  });

  // --- REVIEWS & REPORTS ---
  router.post("/reviews", requireAuth, requireRole("farmer"), (req: AuthenticatedRequest, res) => {
    const { booking_id, rating, comment } = req.body || {};
    const numRating = Math.min(5, Math.max(1, Math.round(Number(rating))));
    if (!booking_id || !comment) {
      res.status(400).json({ error: "Booking ID, rating, and comment are required." });
      return;
    }

    const booking = db
      .prepare("SELECT * FROM bookings WHERE id = ? AND farmer_id = ?")
      .get(Number(booking_id), req.user!.id) as
      | { id: number; equipment_id: number; owner_id: number; status: string }
      | undefined;

    if (!booking) {
      res.status(404).json({ error: "Booking not found for your account." });
      return;
    }
    if (!["Completed", "Accepted"].includes(booking.status)) {
      res.status(400).json({ error: "You can review accepted or completed bookings." });
      return;
    }

    const existing = db.prepare("SELECT id FROM reviews WHERE booking_id = ?").get(booking.id);
    if (existing) {
      res.status(409).json({ error: "Review already submitted for this booking." });
      return;
    }

    db.prepare(
      `INSERT INTO reviews (booking_id, equipment_id, farmer_id, owner_id, rating, comment)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(booking.id, booking.equipment_id, req.user!.id, booking.owner_id, numRating, String(comment).trim());

    const agg = db
      .prepare(
        `SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS cnt
         FROM reviews WHERE owner_id = ?`
      )
      .get(booking.owner_id) as { avg_rating: number; cnt: number };

    db.prepare(
      `UPDATE owner_profiles SET rating_avg = ?, total_reviews = ? WHERE user_id = ?`
    ).run(agg.avg_rating || 4.8, agg.cnt, booking.owner_id);

    res.status(201).json({ ok: true });
  });

  router.post("/reports", requireAuth, (req: AuthenticatedRequest, res) => {
    const { equipment_id, reason, details } = req.body || {};
    if (!equipment_id || !reason) {
      res.status(400).json({ error: "Equipment ID and reason are required." });
      return;
    }
    db.prepare(
      `INSERT INTO reports (equipment_id, reporter_user_id, reason, details, status)
       VALUES (?, ?, ?, ?, 'open')`
    ).run(Number(equipment_id), req.user!.id, String(reason).trim(), String(details || "").trim());
    res.status(201).json({ ok: true });
  });

  // --- OWNER DASHBOARD STATS ---
  router.get("/owner/overview", requireAuth, requireRole("owner", "admin"), (req: AuthenticatedRequest, res) => {
    const ownerId = req.user!.id;
    const listings = db
      .prepare(
        `SELECT e.*, c.name AS category_name
         FROM equipment e JOIN equipment_categories c ON c.id = e.category_id
         WHERE e.owner_id = ?
         ORDER BY e.id DESC`
      )
      .all(ownerId) as Array<Record<string, unknown>>;

    const bookings = db
      .prepare(
        `SELECT b.*, e.name AS equipment_name, u.full_name AS farmer_name, u.phone AS farmer_phone
         FROM bookings b
         JOIN equipment e ON e.id = b.equipment_id
         JOIN users u ON u.id = b.farmer_id
         WHERE b.owner_id = ?
         ORDER BY b.created_at DESC`
      )
      .all(ownerId) as Array<{ status: string; total_price: number; booking_date: string }>;

    const totalEarnings = bookings
      .filter((b) => b.status === "Completed" || b.status === "Accepted")
      .reduce((sum, b) => sum + Number(b.total_price), 0);

    const monthlySeries = [
      { month: "Jul", rentals: 4, revenue: 11200 },
      { month: "Aug", rentals: 6, revenue: 16800 },
      { month: "Sep", rentals: 8, revenue: 21400 },
      { month: "Oct", rentals: 11, revenue: 29500 },
      { month: "Nov", rentals: 9, revenue: 24300 },
      {
        month: "Dec",
        rentals: bookings.length,
        revenue: totalEarnings,
      },
    ];

    res.json({
      stats: {
        total_equipment: listings.length,
        active_listings: listings.filter((l) => Boolean(l.is_available) && l.status === "active").length,
        pending_requests: bookings.filter((b) => b.status === "Pending").length,
        confirmed_bookings: bookings.filter((b) => b.status === "Accepted" || b.status === "Completed").length,
        total_earnings: totalEarnings,
      },
      listings,
      bookings,
      monthly_series: monthlySeries,
    });
  });

  // --- ADMIN DASHBOARD ---
  router.get("/admin/overview", requireAuth, requireRole("admin"), (_req, res) => {
    const totalFarmers = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'farmer'").get() as { c: number }).c;
    const totalOwners = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'owner'").get() as { c: number }).c;
    const totalEquipment = (db.prepare("SELECT COUNT(*) AS c FROM equipment").get() as { c: number }).c;
    const totalBookings = (db.prepare("SELECT COUNT(*) AS c FROM bookings").get() as { c: number }).c;
    const pendingVerificationsCount = (
      db.prepare("SELECT COUNT(*) AS c FROM owner_verification WHERE status = 'pending'").get() as { c: number }
    ).c;
    const openReportsCount = (
      db.prepare("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").get() as { c: number }
    ).c;

    const users = db
      .prepare(
        `SELECT id, full_name, email, phone, role, is_demo, is_active, created_at
         FROM users ORDER BY id DESC`
      )
      .all();

    const verifications = db
      .prepare(
        `SELECT ov.*, u.full_name, u.email, op.business_name, op.district
         FROM owner_verification ov
         JOIN users u ON u.id = ov.owner_user_id
         LEFT JOIN owner_profiles op ON op.user_id = ov.owner_user_id
         ORDER BY CASE WHEN ov.status = 'pending' THEN 0 ELSE 1 END, ov.id DESC`
      )
      .all();

    const reports = db
      .prepare(
        `SELECT r.*, e.name AS equipment_name, e.district, u.full_name AS reporter_name
         FROM reports r
         JOIN equipment e ON e.id = r.equipment_id
         JOIN users u ON u.id = r.reporter_user_id
         ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.id DESC`
      )
      .all();

    const equipment = db
      .prepare(
        `SELECT e.id, e.name, e.district, e.price_per_hour, e.status, e.is_available, e.is_demo,
                c.name AS category_name, u.full_name AS owner_name
         FROM equipment e
         JOIN equipment_categories c ON c.id = e.category_id
         JOIN users u ON u.id = e.owner_id
         ORDER BY e.id DESC`
      )
      .all();

    const bookings = db
      .prepare(
        `SELECT b.*, e.name AS equipment_name, f.full_name AS farmer_name, o.full_name AS owner_name
         FROM bookings b
         JOIN equipment e ON e.id = b.equipment_id
         JOIN users f ON f.id = b.farmer_id
         JOIN users o ON o.id = b.owner_id
         ORDER BY b.id DESC`
      )
      .all();

    const categoryBreakdown = db
      .prepare(
        `SELECT c.name, COUNT(e.id) AS count
         FROM equipment_categories c
         LEFT JOIN equipment e ON e.category_id = c.id
         GROUP BY c.id`
      )
      .all();

    res.json({
      stats: {
        total_farmers: totalFarmers,
        total_owners: totalOwners,
        total_equipment: totalEquipment,
        total_bookings: totalBookings,
        pending_verifications: pendingVerificationsCount,
        open_reports: openReportsCount,
      },
      users,
      verifications,
      reports,
      equipment,
      bookings,
      category_breakdown: categoryBreakdown,
    });
  });

  router.patch("/admin/verifications/:ownerUserId", requireAuth, requireRole("admin"), (req: AuthenticatedRequest, res) => {
    const ownerUserId = Number(req.params.ownerUserId);
    const { decision } = req.body || {};
    if (decision !== "approved" && decision !== "rejected") {
      res.status(400).json({ error: "Decision must be approved or rejected." });
      return;
    }

    const profileStatus = decision === "approved" ? "verified" : "rejected";
    db.prepare(
      `UPDATE owner_verification
       SET status = ?, reviewed_by = ?, reviewed_at = datetime('now')
       WHERE owner_user_id = ?`
    ).run(decision, req.user!.id, ownerUserId);

    db.prepare(`UPDATE owner_profiles SET verification_status = ? WHERE user_id = ?`).run(
      profileStatus,
      ownerUserId
    );

    res.json({ ok: true, verification_status: profileStatus });
  });

  router.patch("/admin/reports/:id", requireAuth, requireRole("admin"), (req, res) => {
    const reportId = Number(req.params.id);
    const { status, flagEquipment } = req.body || {};
    if (!["open", "resolved", "dismissed"].includes(status)) {
      res.status(400).json({ error: "Invalid report status." });
      return;
    }
    const report = db.prepare("SELECT equipment_id FROM reports WHERE id = ?").get(reportId) as
      | { equipment_id: number }
      | undefined;
    if (!report) {
      res.status(404).json({ error: "Report not found." });
      return;
    }
    db.prepare("UPDATE reports SET status = ? WHERE id = ?").run(status, reportId);
    if (flagEquipment) {
      db.prepare("UPDATE equipment SET status = 'flagged' WHERE id = ?").run(report.equipment_id);
    }
    res.json({ ok: true });
  });

  router.patch("/admin/users/:id/status", requireAuth, requireRole("admin"), (req, res) => {
    const id = Number(req.params.id);
    const { is_active } = req.body || {};
    db.prepare("UPDATE users SET is_active = ? WHERE id = ?").run(is_active ? 1 : 0, id);
    res.json({ ok: true });
  });

  router.patch("/admin/equipment/:id/status", requireAuth, requireRole("admin"), (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    if (!["active", "paused", "flagged"].includes(status)) {
      res.status(400).json({ error: "Invalid equipment status." });
      return;
    }
    db.prepare("UPDATE equipment SET status = ? WHERE id = ?").run(status, id);
    res.json({ ok: true });
  });

  // --- NOTIFICATIONS ---
  router.get("/notifications", requireAuth, (req: AuthenticatedRequest, res) => {
    const notifications = db
      .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20")
      .all(req.user!.id);
    res.json({ notifications });
  });

  router.patch("/notifications/read", requireAuth, (req: AuthenticatedRequest, res) => {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.user!.id);
    res.json({ ok: true });
  });

  // --- AI ENDPOINTS ---
  router.post("/ai/match", async (req, res) => {
    try {
      const { cropType, activity, requiredEquipment, farmSizeAcres, district, requiredDate, budget } =
        req.body || {};
      const result = await recommendEquipment({
        cropType: String(cropType || "Paddy"),
        activity: String(activity || "Paddy field preparation"),
        requiredEquipment: requiredEquipment ? String(requiredEquipment) : undefined,
        farmSizeAcres: Number(farmSizeAcres || 2.5),
        district: String(district || "Thanjavur"),
        requiredDate: requiredDate ? String(requiredDate) : undefined,
        budget: budget ? Number(budget) : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to compute AI recommendations.",
      });
    }
  });

  router.post("/ai/activity-plan", async (req, res) => {
    try {
      const { cropType, activity, farmSizeAcres, district } = req.body || {};
      const result = await getActivityPlan({
        cropType: String(cropType || "Paddy"),
        activity: String(activity || "Paddy field preparation"),
        farmSizeAcres: Number(farmSizeAcres || 2.5),
        district: String(district || "Thanjavur"),
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate activity plan.",
      });
    }
  });

  router.post("/ai/voice", async (req, res) => {
    try {
      const { query, language, district } = req.body || {};
      if (!query || !String(query).trim()) {
        res.status(400).json({ error: "Please speak or enter a farming question." });
        return;
      }
      const result = await processFarmVoiceQuery({
        query: String(query),
        language: language === "ta" ? "ta" : "en",
        district: district ? String(district) : "Thanjavur",
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Voice assistant could not process query.",
      });
    }
  });

  return router;
}
