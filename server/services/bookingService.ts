import { calculateRentalCostBreakdown } from "../../shared/costEstimator.ts";
import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { BookingStatus } from "../types.ts";
import { recordAuditEvent } from "./auditService.ts";
import { VALID_BOOKING_TRANSITIONS } from "./bookingHelpers.ts";
import { getNearbyEquipmentAlternatives } from "./equipmentService.ts";

export { getBookingById, listBookingsForUser } from "./bookingQueries.ts";

export interface CreateBookingInput {
  equipment_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  fulfillment?: "Pickup" | "Delivery";
  delivery_village?: string;
  intended_use?: string;
  notes?: string;
  include_operator?: boolean;
  include_fuel?: boolean;
  estimated_distance_km?: number;
  disclosed_additional_fee_inr?: number;
}

interface BookingEquipmentRow {
  id: number;
  owner_id: number;
  name: string;
  category_slug: string;
  price_per_hour: number;
  price_per_day: number;
  is_available: number;
}

function findBookingConflictReason(equipmentId: number, bookingDate: string): string | null {
  const blocked = db
    .prepare(
      "SELECT reason FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?"
    )
    .get(equipmentId, bookingDate) as { reason: string } | undefined;
  if (blocked) {
    return `Date ${bookingDate} is unavailable (${blocked.reason}).`;
  }

  const overlap = db
    .prepare(
      `SELECT id, status FROM bookings
       WHERE equipment_id = ? AND booking_date = ? AND status IN ('Pending', 'Accepted')`
    )
    .get(equipmentId, bookingDate) as { id: number; status: string } | undefined;
  if (overlap) {
    return `Date ${bookingDate} already has an active ${overlap.status.toLowerCase()} booking for this equipment.`;
  }

  const groupOverlap = db
    .prepare(
      `SELECT id, status FROM group_bookings
       WHERE equipment_id = ? AND booking_date = ? AND status IN ('Ready', 'Confirmed')`
    )
    .get(equipmentId, bookingDate) as { id: number; status: string } | undefined;
  if (groupOverlap) {
    return `Date ${bookingDate} already has a ${groupOverlap.status.toLowerCase()} community group booking.`;
  }

  return null;
}

function computeBookingPricing(equip: BookingEquipmentRow, input: CreateBookingInput) {
  const fulfillment =
    input.fulfillment === "Delivery" ? ("Delivery" as const) : ("Pickup" as const);
  const breakdown = calculateRentalCostBreakdown({
    name: equip.name,
    category_slug: equip.category_slug,
    price_per_hour: equip.price_per_hour,
    price_per_day: equip.price_per_day,
    duration_type: input.duration_type,
    duration_value: input.duration_value,
    fulfillment,
    distance_km: input.estimated_distance_km ?? 8,
    include_operator: Boolean(input.include_operator),
    include_fuel: Boolean(input.include_fuel),
    disclosed_additional_fee_inr: input.disclosed_additional_fee_inr ?? 0,
  });

  const hasCustomEstimate = Boolean(
    input.include_operator ||
    input.include_fuel ||
    input.disclosed_additional_fee_inr ||
    fulfillment === "Delivery"
  );
  const committedTotal = hasCustomEstimate
    ? breakdown.total_estimated_inr
    : breakdown.base_rental_inr;

  return { fulfillment, breakdown, committedTotal };
}

/** Creates a simulated booking inside an atomic transaction that prevents date and group conflicts. */
export function createBooking(
  farmer: { id: number; full_name: string },
  input: CreateBookingInput
) {
  const equip = db
    .prepare(
      `SELECT e.*, c.slug AS category_slug
       FROM equipment e JOIN equipment_categories c ON c.id = e.category_id
       WHERE e.id = ? AND e.status = 'active'`
    )
    .get(input.equipment_id) as BookingEquipmentRow | undefined;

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
    throw new AppError(409, "This equipment is currently paused by its owner.", {
      code: "EQUIPMENT_PAUSED",
      extra: { alternatives },
    });
  }

  const { fulfillment, breakdown, committedTotal } = computeBookingPricing(equip, input);
  type TxOutcome = { ok: true; id: number; total_price: number } | { ok: false; conflict: string };

  const createBookingTx = db.transaction((): TxOutcome => {
    const conflictReason = findBookingConflictReason(equip.id, input.booking_date);
    if (conflictReason) {
      return { ok: false, conflict: conflictReason };
    }

    const deliveryVillage =
      fulfillment === "Delivery" ? input.delivery_village?.trim() || null : null;
    const intendedUse = input.intended_use?.trim() || null;

    const info = db
      .prepare(
        `INSERT INTO bookings (
          equipment_id, farmer_id, owner_id, booking_date, duration_type, duration_value,
          total_price, cost_breakdown_json, fulfillment, delivery_village, intended_use, notes, status, is_simulated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 1)`
      )
      .run(
        equip.id,
        farmer.id,
        equip.owner_id,
        input.booking_date,
        input.duration_type,
        input.duration_value,
        committedTotal,
        JSON.stringify(breakdown),
        fulfillment,
        deliveryVillage,
        intendedUse,
        input.notes || ""
      );

    db.prepare(
      `INSERT INTO notifications (user_id, title, message, type) VALUES (?, 'New Booking Request', ?, 'booking')`
    ).run(
      equip.owner_id,
      `${farmer.full_name} requested ${equip.name} for ${input.booking_date} (${input.duration_value} ${input.duration_type}).`
    );

    return { ok: true, id: Number(info.lastInsertRowid), total_price: committedTotal };
  });

  const outcome = createBookingTx();
  if (!outcome.ok) {
    const { alternatives } = getNearbyEquipmentAlternatives(equip.id, input.booking_date);
    throw new AppError(409, outcome.conflict, {
      code: "BOOKING_CONFLICT",
      extra: { alternatives },
    });
  }

  recordAuditEvent({
    actorUserId: farmer.id,
    action: "BOOKING_CREATED",
    entityType: "booking",
    entityId: outcome.id,
    details: { equipment_id: equip.id, booking_date: input.booking_date, fulfillment },
  });

  return {
    id: outcome.id,
    total_price: outcome.total_price,
    cost_breakdown: breakdown,
    fulfillment,
    delivery_village: fulfillment === "Delivery" ? input.delivery_village?.trim() || null : null,
    intended_use: input.intended_use?.trim() || null,
    status: "Pending" as const,
    is_simulated: true,
  };
}

/** Transitions a booking's workflow status while enforcing role permissions and state rules. */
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

  if (!booking) throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");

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

  const allowedNext = VALID_BOOKING_TRANSITIONS[booking.status] || [];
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

  recordAuditEvent({
    actorUserId: actor.id,
    action: "BOOKING_STATUS_UPDATED",
    entityType: "booking",
    entityId: bookingId,
    details: { previous_status: booking.status, status, actor_role: actor.role },
  });

  return status;
}
