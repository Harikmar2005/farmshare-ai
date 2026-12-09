import { db, DISTRICT_COORDS } from "../../db.ts";
import { invalidateEquipmentCaches } from "../../lib/cache.ts";
import { AppError } from "../../middleware/errorHandler.ts";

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
  doc_reference?: string;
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

function assertEquipmentOwner(equipmentId: number, actor: { id: number; role: string }): void {
  const existing = db.prepare("SELECT owner_id FROM equipment WHERE id = ?").get(equipmentId) as
    { owner_id: number } | undefined;
  if (!existing) {
    throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
  }
  if (existing.owner_id !== actor.id && actor.role !== "admin") {
    throw new AppError(403, "You can only modify your own equipment listings.", "FORBIDDEN");
  }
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

  const docRef = input.doc_reference?.trim() || "";
  const docStatus = docRef ? "pending" : "unverified";

  const info = db
    .prepare(
      `INSERT INTO equipment (
        owner_id, category_id, name, tamil_name, description, image_url, image_kind,
        price_per_hour, price_per_day, village, town, district, latitude, longitude,
        condition, specifications_json, suitable_crops_json, suitable_activities_json,
        is_available, status, is_demo, doc_reference, doc_verification_status
      ) VALUES (?, ?, ?, ?, ?, ?, 'photo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', 0, ?, ?)`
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
      JSON.stringify(input.suitable_activities || ["General farming"]),
      docRef,
      docStatus
    );

  invalidateEquipmentCaches();
  return Number(info.lastInsertRowid);
}

function buildEquipmentUpdateParams(input: UpdateEquipmentInput, id: number): unknown[] {
  const coords = input.district ? DISTRICT_COORDS[input.district] : undefined;
  const availValue = input.is_available === undefined ? null : Number(input.is_available);
  return [
    input.name ?? null,
    input.description ?? null,
    input.price_per_hour ?? null,
    input.price_per_day ?? null,
    input.condition ?? null,
    availValue,
    input.district ?? null,
    input.town ?? null,
    input.village ?? null,
    coords?.lat ?? null,
    coords?.lng ?? null,
    id,
  ];
}

/**
 * Updates an equipment listing after verifying owner or admin authorization.
 */
export function updateEquipmentListing(
  id: number,
  actor: { id: number; role: string },
  input: UpdateEquipmentInput
): void {
  assertEquipmentOwner(id, actor);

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
  ).run(...buildEquipmentUpdateParams(input, id));
  invalidateEquipmentCaches();
}

/**
 * Deletes an equipment listing after verifying owner or admin authorization.
 */
export function deleteEquipmentListing(id: number, actor: { id: number; role: string }): void {
  assertEquipmentOwner(id, actor);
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
  assertEquipmentOwner(equipmentId, actor);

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

/**
 * Allows an equipment owner to submit or update machinery registration/RC document references for review.
 */
export function submitEquipmentDocVerification(
  equipmentId: number,
  actor: { id: number; role: string },
  docReference: string
): { ok: true; doc_verification_status: "pending" } {
  assertEquipmentOwner(equipmentId, actor);
  db.prepare(
    `UPDATE equipment SET doc_reference = ?, doc_verification_status = 'pending' WHERE id = ?`
  ).run(docReference.trim(), equipmentId);
  invalidateEquipmentCaches();
  return { ok: true, doc_verification_status: "pending" };
}
