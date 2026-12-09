import { parseJsonStringArray } from "../../../shared/formatters.ts";
import { db, DISTRICT_COORDS } from "../../db.ts";
import { categoriesCache, equipmentListCache } from "../../lib/cache.ts";
import { AppError } from "../../middleware/errorHandler.ts";
import type { EquipmentQueryRow } from "../../types.ts";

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

function serializeEquipmentRow(row: EquipmentQueryRow) {
  return {
    ...row,
    specifications: JSON.parse(row.specifications_json || "{}") as Record<string, string>,
    suitable_crops: parseJsonStringArray(row.suitable_crops_json),
    suitable_activities: parseJsonStringArray(row.suitable_activities_json),
    is_available: Boolean(row.is_available),
    is_demo: Boolean(row.is_demo),
  };
}

function buildEquipmentWhereClause(q: EquipmentListFilters): {
  whereSql: string;
  params: unknown[];
} {
  const conditions: string[] = ["e.status = 'active'", "u.is_active = 1"];
  const params: unknown[] = [];

  if (q.category && q.category !== "all") {
    conditions.push("(c.slug = ? OR CAST(e.category_id AS TEXT) = ?)");
    params.push(q.category, q.category);
  }
  if (q.district && q.district !== "All") {
    conditions.push("LOWER(e.district) = LOWER(?)");
    params.push(q.district);
  }
  if (q.maxPrice > 0) {
    conditions.push("e.price_per_hour <= ?");
    params.push(q.maxPrice);
  }
  if (q.availableOnly === "true") {
    conditions.push("e.is_available = 1");
  }
  const search = q.search.toLowerCase();
  if (search) {
    const likeTerm = `%${search}%`;
    conditions.push(
      `(LOWER(e.name) LIKE ? OR LOWER(e.tamil_name) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(e.district) LIKE ? OR LOWER(e.town) LIKE ? OR LOWER(e.village) LIKE ? OR LOWER(e.suitable_crops_json) LIKE ?)`
    );
    params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
  }

  return { whereSql: conditions.join(" AND "), params };
}

function getSortOrderSql(sort: EquipmentListFilters["sort"]): string {
  if (sort === "price_asc") return "e.price_per_hour ASC, distance_km ASC";
  if (sort === "price_desc") return "e.price_per_hour DESC, distance_km ASC";
  if (sort === "rating") return "rating_avg DESC, distance_km ASC";
  return "distance_km ASC, e.id ASC";
}

/**
 * Lists all eight equipment categories with active equipment listing counts.
 */
export function listCategoriesWithCounts() {
  const cached = categoriesCache.get("categories");
  if (cached) return cached;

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
  const nearDistrict = q.nearDistrict || q.district || "Thanjavur";
  const cacheKey = JSON.stringify([
    q.search.trim().toLowerCase(),
    q.category,
    q.district.toLowerCase(),
    q.maxPrice,
    q.availableOnly || "false",
    nearDistrict.toLowerCase(),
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

  const offset = (q.page - 1) * q.limit;
  const refCoord = DISTRICT_COORDS[nearDistrict] || DISTRICT_COORDS.Thanjavur;
  const { whereSql, params } = buildEquipmentWhereClause(q);
  const orderSql = getSortOrderSql(q.sort);

  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       JOIN users u ON u.id = e.owner_id
       WHERE ${whereSql}`
    )
    .get(...params) as { total: number };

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
    .all(refCoord.lat, refCoord.lng, ...params, q.limit, offset) as Array<
    EquipmentQueryRow & { distance_km: number }
  >;

  const items = rows.map((row) => ({
    ...serializeEquipmentRow(row),
    distance_km: Number(row.distance_km),
  }));

  const total = countRow.total;
  const result = {
    equipment: items,
    districts: Object.keys(DISTRICT_COORDS),
    pagination: {
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    },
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
       WHERE equipment_id = ? AND status IN ('Pending', 'Accepted')
       UNION ALL
       SELECT booking_date, ('Group ' || status) AS status FROM group_bookings
       WHERE equipment_id = ? AND status IN ('Ready', 'Confirmed')`
    )
    .all(id, id) as Array<{ booking_date: string; status: string }>;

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
    equipment: serializeEquipmentRow(row),
    blocked_dates: blockedDates,
    booked_dates: bookedDates,
    reviews,
  };
}
