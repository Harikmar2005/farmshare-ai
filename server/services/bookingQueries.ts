import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import { type RawBookingContactRow, sanitizeBookingPhones } from "./bookingHelpers.ts";

/** Lists paginated bookings scoped to the requesting farmer, owner, or admin. */
export function listBookingsForUser(
  user: { id: number; role: "farmer" | "owner" | "admin" },
  page: number,
  limit: number
) {
  const offset = (page - 1) * limit;
  let where = "1=1";
  const params: unknown[] = [];

  if (user.role === "farmer") {
    where = "b.farmer_id = ?";
    params.push(user.id);
  } else if (user.role === "owner") {
    where = "b.owner_id = ?";
    params.push(user.id);
  }

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM bookings b WHERE ${where}`)
    .get(...params) as { total: number };

  const rows = db
    .prepare(
      `SELECT b.*, e.name AS equipment_name, e.tamil_name AS equipment_tamil_name,
              e.image_url, e.district, e.town,
              f.full_name AS farmer_name, f.phone AS raw_farmer_phone,
              o.full_name AS owner_name, o.phone AS raw_owner_phone,
              COALESCE(op.business_name, o.full_name) AS owner_business,
              (SELECT COUNT(*) FROM reviews r WHERE r.booking_id = b.id) AS has_review
       FROM bookings b
       JOIN equipment e ON e.id = b.equipment_id
       JOIN users f ON f.id = b.farmer_id
       JOIN users o ON o.id = b.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = b.owner_id
       WHERE ${where}
       ORDER BY b.created_at DESC, b.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as RawBookingContactRow[];

  return {
    bookings: rows.map((row) => sanitizeBookingPhones(row, user)),
    pagination: {
      page,
      limit,
      total: countRow.total,
      totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
    },
  };
}

/** Retrieves a single booking after verifying the caller is farmer, owner, or admin. */
export function getBookingById(
  bookingId: number,
  user: { id: number; role: "farmer" | "owner" | "admin" }
) {
  const booking = db
    .prepare(
      `SELECT b.*, e.name AS equipment_name, e.tamil_name AS equipment_tamil_name,
              e.image_url, e.district, e.town,
              f.full_name AS farmer_name, f.phone AS raw_farmer_phone,
              o.full_name AS owner_name, o.phone AS raw_owner_phone,
              COALESCE(op.business_name, o.full_name) AS owner_business
       FROM bookings b
       JOIN equipment e ON e.id = b.equipment_id
       JOIN users f ON f.id = b.farmer_id
       JOIN users o ON o.id = b.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = b.owner_id
       WHERE b.id = ?`
    )
    .get(bookingId) as RawBookingContactRow | undefined;

  if (!booking) {
    throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
  }
  if (user.role !== "admin" && booking.farmer_id !== user.id && booking.owner_id !== user.id) {
    throw new AppError(403, "You are not authorized to view this booking.", "FORBIDDEN");
  }

  return sanitizeBookingPhones(booking, user);
}
