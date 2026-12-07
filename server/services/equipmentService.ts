import { db, DISTRICT_COORDS } from "../db.ts";
import { categoriesCache, equipmentListCache, invalidateEquipmentCaches } from "../lib/cache.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { EquipmentQueryRow } from "../types.ts";

export interface EquipmentListFilters {
  search: string;
  category: string;
  district: string;
  maxPrice: number;
  availableOnly?: "true" | "false";
  nearDistrict: string;
  sort: "distance" | "price_asc" | "price_desc" | "rating";
  page: number;
  limit: number;
}

export interface CreateEquipmentInput {
  category_id: number;
  name: string;
  tamil_name?: string;
  description: string;
  image_url?: string;
  price_per_hour: number;
  price_per_day: number;
  village?: string;
  town?: string;
  district: string;
  condition: "Excellent" | "Good" | "Fair";
  specifications?: Record<string, string>;
  suitable_crops?: string[];
  suitable_activities?: string[];
}

export interface UpdateEquipmentInput {
  name?: string;
  description?: string;
  price_per_hour?: number;
  price_per_day?: number;
  condition?: "Excellent" | "Good" | "Fair";
  is_available?: boolean;
  district?: string;
  town?: string;
  village?: string;
}

/**
 * Lists all eight equipment categories with active equipment listing counts.
 */
export function listCategoriesWithCounts() {
  const cached = categoriesCache.get("categories");
  if (cached) {
    return cached;
  }

  const rows = db
    .prepare(
      `SELECT c.*, COUNT(e.id) AS equipment_count
       FROM equipment_categories c
       LEFT JOIN equipment e ON e.category_id = c.id AND e.status = 'active'
       GROUP BY c.id
       ORDER BY c.id`
    )
    .all();

  categoriesCache.set("categories", rows);
  return rows;
}

/**
 * Searches, filters, sorts, and paginates active equipment listings with distance calculation.
 */
export function listEquipment(q: EquipmentListFilters) {
  const cacheKey = JSON.stringify([
    q.search.trim().toLowerCase(),
    q.category,
    q.district.toLowerCase(),
    q.maxPrice,
    q.availableOnly || "false",
    (q.nearDistrict || q.district || "Thanjavur").toLowerCase(),
    q.sort,
    q.page,
    q.limit,
  ]);
  const cached = equipmentListCache.get(cacheKey);
  if (cached) {
    return cached as {
      equipment: Array<Record<string, unknown>>;
      districts: string[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    };
  }

  const search = q.search.toLowerCase();
  const category = q.category;
  const district = q.district;
  const maxPrice = q.maxPrice;
  const availableOnly = q.availableOnly === "true";
  const nearDistrict = q.nearDistrict || district || "Thanjavur";
  const sort = q.sort;

  const page = q.page;
  const limit = q.limit;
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
              u.full_name AS owner_name,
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

  const result = {
    equipment: items,
    districts: Object.keys(DISTRICT_COORDS),
    pagination: { page, limit, total, totalPages },
  };
  equipmentListCache.set(cacheKey, result);
  return result;
}

/**
 * Fetches full details, blocked/booked dates, and farmer reviews for a single listing.
 */
export function getEquipmentDetail(
  id: number,
  viewer?: { id: number; role: "farmer" | "owner" | "admin" }
) {
  const row = db
    .prepare(
      `SELECT e.*, c.name AS category_name, c.slug AS category_slug, c.tamil_name AS category_tamil_name,
              u.full_name AS owner_name, u.is_active AS owner_is_active,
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
    viewer?.role === "admin" || (viewer?.id !== undefined && viewer.id === row.owner_id);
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

  return {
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
  };
}

export interface EquipmentAlternativeItem {
  id: number;
  name: string;
  tamil_name: string;
  category_id: number;
  category_name: string;
  district: string;
  town: string;
  village: string;
  price_per_hour: number;
  price_per_day: number;
  condition: string;
  distance_km: number;
  next_available_date: string;
  image_url: string;
  business_name: string;
  rating_avg: number;
}

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function findNextAvailableDate(equipmentId: number, fromDateStr: string): string {
  const todayStr = new Date().toISOString().slice(0, 10);
  const startStr = fromDateStr >= todayStr ? fromDateStr : todayStr;

  const blocked = db
    .prepare(
      "SELECT blocked_date FROM equipment_availability WHERE equipment_id = ? AND blocked_date >= ?"
    )
    .all(equipmentId, startStr) as Array<{ blocked_date: string }>;
  const booked = db
    .prepare(
      `SELECT booking_date FROM bookings
       WHERE equipment_id = ? AND booking_date >= ? AND status IN ('Pending', 'Accepted')`
    )
    .all(equipmentId, startStr) as Array<{ booking_date: string }>;

  const busy = new Set<string>([
    ...blocked.map((b) => b.blocked_date),
    ...booked.map((b) => b.booking_date),
  ]);

  for (let offset = 0; offset < 60; offset += 1) {
    const candidate = addDaysIso(startStr, offset);
    if (!busy.has(candidate)) {
      return candidate;
    }
  }
  return startStr;
}

/**
 * Finds up to 4 active, free equipment listings in the same category sorted by distance from the requested listing.
 */
export function getNearbyEquipmentAlternatives(
  equipmentId: number,
  dateStr?: string
): { equipment_id: number; date: string; alternatives: EquipmentAlternativeItem[] } {
  const targetDate = dateStr || new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const source = db
    .prepare("SELECT id, category_id, latitude, longitude FROM equipment WHERE id = ?")
    .get(equipmentId) as
    { id: number; category_id: number; latitude: number; longitude: number } | undefined;

  if (!source) {
    throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
  }

  const rows = db
    .prepare(
      `SELECT e.id, e.name, e.tamil_name, e.category_id, c.name AS category_name,
              e.district, e.town, e.village, e.price_per_hour, e.price_per_day,
              e.condition, e.image_url,
              COALESCE(op.business_name, u.full_name) AS business_name,
              COALESCE(op.rating_avg, 4.7) AS rating_avg,
              haversine_km(?, ?, e.latitude, e.longitude) AS distance_km
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       JOIN users u ON u.id = e.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = e.owner_id
       WHERE e.status = 'active'
         AND u.is_active = 1
         AND e.is_available = 1
         AND e.category_id = ?
         AND e.id != ?
         AND NOT EXISTS (
           SELECT 1 FROM equipment_availability ea
           WHERE ea.equipment_id = e.id AND ea.blocked_date = ?
         )
         AND NOT EXISTS (
           SELECT 1 FROM bookings b
           WHERE b.equipment_id = e.id AND b.booking_date = ? AND b.status IN ('Pending', 'Accepted')
         )
       ORDER BY distance_km ASC, e.id ASC
       LIMIT 4`
    )
    .all(
      source.latitude,
      source.longitude,
      source.category_id,
      source.id,
      targetDate,
      targetDate
    ) as Array<Omit<EquipmentAlternativeItem, "next_available_date">>;

  const alternatives: EquipmentAlternativeItem[] = rows.map((row) => ({
    ...row,
    distance_km: Number(row.distance_km),
    next_available_date: findNextAvailableDate(row.id, targetDate),
  }));

  return {
    equipment_id: source.id,
    date: targetDate,
    alternatives,
  };
}

/**
 * Creates a new agricultural equipment listing owned by the authenticated user.
 */
export function createEquipmentListing(ownerId: number, input: CreateEquipmentInput): number {
  const catExists = db
    .prepare("SELECT id FROM equipment_categories WHERE id = ?")
    .get(input.category_id);
  if (!catExists) {
    throw new AppError(400, "Invalid equipment category ID.", "INVALID_CATEGORY");
  }

  const coords = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const safeImg =
    typeof input.image_url === "string" &&
    (input.image_url.startsWith("/src/assets/") || input.image_url.startsWith("/uploads/"))
      ? input.image_url
      : "/src/assets/images/equip_tractor_rotavator_1796303237658.webp";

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
      ownerId,
      input.category_id,
      input.name,
      input.tamil_name || input.name,
      input.description,
      safeImg,
      input.price_per_hour,
      input.price_per_day,
      input.village || input.district,
      input.town || input.district,
      input.district,
      coords.lat,
      coords.lng,
      input.condition,
      JSON.stringify(input.specifications || {}),
      JSON.stringify(input.suitable_crops || ["Paddy"]),
      JSON.stringify(input.suitable_activities || ["General farming"])
    );

  invalidateEquipmentCaches();
  return Number(info.lastInsertRowid);
}

/**
 * Updates an equipment listing after verifying owner or admin authorization.
 */
export function updateEquipmentListing(
  id: number,
  actor: { id: number; role: string },
  input: UpdateEquipmentInput
): void {
  const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
    { owner_id: number } | undefined;

  if (!existing) {
    throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
  }
  if (existing.owner_id !== actor.id && actor.role !== "admin") {
    throw new AppError(403, "You can only edit your own equipment listings.", "FORBIDDEN");
  }

  const coords = input.district ? DISTRICT_COORDS[input.district] : undefined;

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
    input.name ?? null,
    input.description ?? null,
    input.price_per_hour ?? null,
    input.price_per_day ?? null,
    input.condition ?? null,
    input.is_available !== undefined ? (input.is_available ? 1 : 0) : null,
    input.district ?? null,
    input.town ?? null,
    input.village ?? null,
    coords?.lat ?? null,
    coords?.lng ?? null,
    id
  );
  invalidateEquipmentCaches();
}

/**
 * Deletes an equipment listing after verifying owner or admin authorization.
 */
export function deleteEquipmentListing(id: number, actor: { id: number; role: string }): void {
  const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(id) as
    { owner_id: number } | undefined;
  if (!existing) {
    throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
  }
  if (existing.owner_id !== actor.id && actor.role !== "admin") {
    throw new AppError(403, "You can only delete your own listings.", "FORBIDDEN");
  }
  db.prepare("DELETE FROM equipment WHERE id = ?").run(id);
  invalidateEquipmentCaches();
}

/**
 * Blocks or unblocks a calendar date for an owner's equipment listing.
 */
export function updateEquipmentAvailability(
  equipmentId: number,
  actor: { id: number; role: string },
  input: { blocked_date: string; reason?: string; unblock?: boolean }
): void {
  const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(equipmentId) as
    { owner_id: number } | undefined;

  if (!existing) {
    throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
  }
  if (existing.owner_id !== actor.id && actor.role !== "admin") {
    throw new AppError(403, "Unauthorized availability change.", "FORBIDDEN");
  }

  if (input.unblock) {
    db.prepare(
      "DELETE FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?"
    ).run(equipmentId, input.blocked_date);
  } else {
    db.prepare(
      `INSERT OR REPLACE INTO equipment_availability (equipment_id, blocked_date, reason)
       VALUES (?, ?, ?)`
    ).run(equipmentId, input.blocked_date, input.reason || "Reserved by owner");
  }
}

/**
 * Records a verified farmer review for a completed booking and updates owner aggregate rating.
 */
export function createReview(
  farmerId: number,
  input: { booking_id: number; rating: number; comment: string }
): void {
  const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(input.booking_id) as
    | { id: number; farmer_id: number; equipment_id: number; owner_id: number; status: string }
    | undefined;

  if (!booking) {
    throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
  }
  if (booking.farmer_id !== farmerId) {
    throw new AppError(403, "You can only review your own bookings.", "FORBIDDEN");
  }
  if (booking.status !== "Completed") {
    throw new AppError(400, "You can only review completed bookings.", "INVALID_REVIEW_STATE");
  }

  const existing = db.prepare("SELECT id FROM reviews WHERE booking_id = ?").get(booking.id);
  if (existing) {
    throw new AppError(409, "Review already submitted for this booking.", "REVIEW_EXISTS");
  }

  db.prepare(
    `INSERT INTO reviews (booking_id, equipment_id, farmer_id, owner_id, rating, comment)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(booking.id, booking.equipment_id, farmerId, booking.owner_id, input.rating, input.comment);

  const agg = db
    .prepare(
      `SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS cnt
       FROM reviews WHERE owner_id = ?`
    )
    .get(booking.owner_id) as { avg_rating: number; cnt: number };

  db.prepare("UPDATE owner_profiles SET rating_avg = ?, total_reviews = ? WHERE user_id = ?").run(
    agg.avg_rating || 4.8,
    agg.cnt,
    booking.owner_id
  );
  invalidateEquipmentCaches();
}

/**
 * Files a moderation report against an equipment listing.
 */
export function createEquipmentReport(
  reporterUserId: number,
  input: { equipment_id: number; reason: string; details?: string }
): void {
  const equipExists = db.prepare("SELECT id FROM equipment WHERE id = ?").get(input.equipment_id);
  if (!equipExists) {
    throw new AppError(404, "Equipment listing not found.", "EQUIPMENT_NOT_FOUND");
  }

  db.prepare(
    `INSERT INTO reports (equipment_id, reporter_user_id, reason, details, status)
     VALUES (?, ?, ?, ?, 'open')`
  ).run(input.equipment_id, reporterUserId, input.reason, input.details || "");
}
