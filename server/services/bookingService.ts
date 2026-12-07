import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import { getNearbyEquipmentAlternatives } from "./equipmentService.ts";
import type { BookingStatus } from "../types.ts";

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  Pending: ["Accepted", "Rejected", "Cancelled"],
  Accepted: ["Completed", "Cancelled"],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

export interface CreateBookingInput {
  equipment_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  fulfillment?: "Pickup" | "Delivery";
  delivery_village?: string;
  intended_use?: string;
  notes?: string;
}

interface RawBookingContactRow {
  farmer_id: number;
  owner_id: number;
  status: BookingStatus;
  raw_farmer_phone?: string | null;
  raw_owner_phone?: string | null;
  [key: string]: unknown;
}

function sanitizeBookingPhones<T extends RawBookingContactRow>(
  row: T,
  user: { id: number; role: "farmer" | "owner" | "admin" }
) {
  const { raw_farmer_phone, raw_owner_phone, ...rest } = row;
  const isAcceptedOrCompleted = row.status === "Accepted" || row.status === "Completed";

  if (user.role === "admin") {
    return {
      ...rest,
      owner_phone: raw_owner_phone ?? null,
      farmer_phone: raw_farmer_phone ?? null,
    };
  }

  return {
    ...rest,
    owner_phone:
      row.farmer_id === user.id && isAcceptedOrCompleted ? (raw_owner_phone ?? null) : null,
    farmer_phone:
      row.owner_id === user.id && isAcceptedOrCompleted ? (raw_farmer_phone ?? null) : null,
  };
}

/**
 * Lists paginated bookings scoped to the requesting farmer, owner, or admin.
 */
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

  const bookings = rows.map((row) => sanitizeBookingPhones(row, user));

  return {
    bookings,
    pagination: {
      page,
      limit,
      total: countRow.total,
      totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
    },
  };
}

/**
 * Retrieves a single booking after verifying the caller is farmer, owner, or admin.
 */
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

/**
 * Creates a simulated booking inside an atomic transaction that prevents date conflicts.
 */
export function createBooking(
  farmer: { id: number; full_name: string },
  input: CreateBookingInput
) {
  const equip = db
    .prepare("SELECT * FROM equipment WHERE id = ? AND status = 'active'")
    .get(input.equipment_id) as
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
    throw new AppError(404, "Equipment listing not found or inactive.", "EQUIPMENT_NOT_FOUND");
  }
  if (equip.owner_id === farmer.id) {
    throw new AppError(
      400,
      "You cannot book your own equipment listing.",
      "SELF_BOOKING_NOT_ALLOWED"
    );
  }
  if (!equip.is_available) {
    const { alternatives } = getNearbyEquipmentAlternatives(equip.id, input.booking_date);
    throw new AppError(
      409,
      "This equipment is currently paused by its owner.",
      "EQUIPMENT_PAUSED",
      undefined,
      { alternatives }
    );
  }

  type BookingTxOutcome =
    { ok: true; id: number; total_price: number } | { ok: false; conflict: string };

  const createBookingTx = db.transaction((): BookingTxOutcome => {
    const blocked = db
      .prepare(
        "SELECT reason FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?"
      )
      .get(equip.id, input.booking_date) as { reason: string } | undefined;
    if (blocked) {
      return {
        ok: false,
        conflict: `Date ${input.booking_date} is unavailable (${blocked.reason}).`,
      };
    }

    const overlap = db
      .prepare(
        `SELECT id, status FROM bookings
         WHERE equipment_id = ? AND booking_date = ? AND status IN ('Pending', 'Accepted')`
      )
      .get(equip.id, input.booking_date) as { id: number; status: string } | undefined;
    if (overlap) {
      return {
        ok: false,
        conflict: `Date ${input.booking_date} already has an active ${overlap.status.toLowerCase()} booking for this equipment.`,
      };
    }

    const total_price =
      input.duration_type === "hours"
        ? Math.round(equip.price_per_hour * input.duration_value)
        : Math.round(equip.price_per_day * input.duration_value);

    const fulfillment = input.fulfillment === "Delivery" ? "Delivery" : "Pickup";
    const deliveryVillage =
      fulfillment === "Delivery" ? input.delivery_village?.trim() || null : null;
    const intendedUse = input.intended_use?.trim() || null;

    const info = db
      .prepare(
        `INSERT INTO bookings (
          equipment_id, farmer_id, owner_id, booking_date, duration_type, duration_value,
          total_price, fulfillment, delivery_village, intended_use, notes, status, is_simulated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 1)`
      )
      .run(
        equip.id,
        farmer.id,
        equip.owner_id,
        input.booking_date,
        input.duration_type,
        input.duration_value,
        total_price,
        fulfillment,
        deliveryVillage,
        intendedUse,
        input.notes || ""
      );

    db.prepare(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES (?, 'New Booking Request', ?, 'booking')`
    ).run(
      equip.owner_id,
      `${farmer.full_name} requested ${equip.name} for ${input.booking_date} (${input.duration_value} ${input.duration_type}).`
    );

    return { ok: true, id: Number(info.lastInsertRowid), total_price };
  });

  const outcome = createBookingTx();
  if (!outcome.ok) {
    const { alternatives } = getNearbyEquipmentAlternatives(equip.id, input.booking_date);
    throw new AppError(409, outcome.conflict, "BOOKING_CONFLICT", undefined, { alternatives });
  }

  return {
    id: outcome.id,
    total_price: outcome.total_price,
    fulfillment: input.fulfillment === "Delivery" ? "Delivery" : "Pickup",
    delivery_village:
      input.fulfillment === "Delivery" ? input.delivery_village?.trim() || null : null,
    intended_use: input.intended_use?.trim() || null,
    status: "Pending" as const,
    is_simulated: true,
  };
}

/**
 * Transitions a booking's workflow status while enforcing role permissions and state rules.
 */
export function updateBookingStatus(
  bookingId: number,
  actor: { id: number; role: "farmer" | "owner" | "admin" },
  status: BookingStatus
): BookingStatus {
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
        status: BookingStatus;
        equipment_name: string;
      }
    | undefined;

  if (!booking) {
    throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
  }

  const isOwner = actor.role === "owner" && booking.owner_id === actor.id;
  const isFarmer = actor.role === "farmer" && booking.farmer_id === actor.id;
  const isAdmin = actor.role === "admin";

  if (!isOwner && !isFarmer && !isAdmin) {
    throw new AppError(403, "You are not authorized to modify this booking.", "FORBIDDEN");
  }

  if (isFarmer && status !== "Cancelled") {
    throw new AppError(403, "Farmers can only cancel their own bookings.", "FORBIDDEN");
  }
  if (isOwner && !["Accepted", "Rejected", "Completed"].includes(status)) {
    throw new AppError(403, "Owners can only accept, reject, or complete bookings.", "FORBIDDEN");
  }

  const allowedNext = VALID_TRANSITIONS[booking.status] || [];
  if (!allowedNext.includes(status)) {
    throw new AppError(
      409,
      `Cannot transition booking from ${booking.status} to ${status}.`,
      "INVALID_STATUS_TRANSITION"
    );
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

  return status;
}
