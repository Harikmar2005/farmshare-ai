import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { DisputeCategory, DisputeStatus } from "../types.ts";
import { recordAuditEvent } from "./auditService.ts";

export interface BookingDisputeRow {
  id: number;
  booking_id: number;
  reporter_user_id: number;
  reporter_name: string;
  equipment_name: string;
  booking_date: string;
  category: DisputeCategory;
  description: string;
  status: DisputeStatus;
  resolution_note: string;
  resolved_by: number | null;
  created_at: string;
  updated_at: string;
}

/**
 * Allows the farmer or equipment owner of an Accepted/Completed booking to file a structured dispute.
 */
export function createBookingDispute(
  bookingId: number,
  actor: { id: number; role: "farmer" | "owner" | "admin"; full_name: string },
  input: { category: DisputeCategory; description: string }
): BookingDisputeRow {
  const booking = db
    .prepare(
      `SELECT b.id, b.farmer_id, b.owner_id, b.status, e.name AS equipment_name
       FROM bookings b
       JOIN equipment e ON e.id = b.equipment_id
       WHERE b.id = ?`
    )
    .get(bookingId) as
    | {
        id: number;
        farmer_id: number;
        owner_id: number;
        status: string;
        equipment_name: string;
      }
    | undefined;

  if (!booking) {
    throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
  }

  const isParticipant = booking.farmer_id === actor.id || booking.owner_id === actor.id;
  if (!isParticipant && actor.role !== "admin") {
    throw new AppError(403, "Only participants in this booking may raise a dispute.", "FORBIDDEN");
  }

  if (booking.status !== "Accepted" && booking.status !== "Completed") {
    throw new AppError(
      409,
      "Disputes can only be filed for accepted or completed bookings.",
      "INVALID_DISPUTE_STATE"
    );
  }

  const duplicateOpen = db
    .prepare(
      `SELECT id FROM booking_disputes
       WHERE booking_id = ? AND reporter_user_id = ? AND status IN ('open', 'investigating')`
    )
    .get(bookingId, actor.id);
  if (duplicateOpen) {
    throw new AppError(
      409,
      "An active dispute already exists for this booking.",
      "DISPUTE_ALREADY_OPEN"
    );
  }

  const info = db
    .prepare(
      `INSERT INTO booking_disputes (booking_id, reporter_user_id, category, description, status)
       VALUES (?, ?, ?, ?, 'open')`
    )
    .run(bookingId, actor.id, input.category, input.description);

  const counterPartyId = actor.id === booking.farmer_id ? booking.owner_id : booking.farmer_id;
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'admin')`
  ).run(
    counterPartyId,
    "Booking Dispute Opened",
    `A ${input.category.toLowerCase()} dispute was raised for ${booking.equipment_name} (Booking #${bookingId}).`
  );

  recordAuditEvent({
    actorUserId: actor.id,
    action: "BOOKING_DISPUTE_CREATED",
    entityType: "booking_dispute",
    entityId: Number(info.lastInsertRowid),
    details: { booking_id: bookingId, category: input.category },
  });

  return db
    .prepare(
      `SELECT d.*, u.full_name AS reporter_name, e.name AS equipment_name, b.booking_date
       FROM booking_disputes d
       JOIN users u ON u.id = d.reporter_user_id
       JOIN bookings b ON b.id = d.booking_id
       JOIN equipment e ON e.id = b.equipment_id
       WHERE d.id = ?`
    )
    .get(Number(info.lastInsertRowid)) as BookingDisputeRow;
}

/**
 * Lists booking disputes visible to the current farmer, owner, or administrator.
 */
export function listDisputesForUser(user: {
  id: number;
  role: "farmer" | "owner" | "admin";
}): BookingDisputeRow[] {
  if (user.role === "admin") {
    return db
      .prepare(
        `SELECT d.*, u.full_name AS reporter_name, e.name AS equipment_name, b.booking_date
         FROM booking_disputes d
         JOIN users u ON u.id = d.reporter_user_id
         JOIN bookings b ON b.id = d.booking_id
         JOIN equipment e ON e.id = b.equipment_id
         ORDER BY CASE WHEN d.status IN ('open', 'investigating') THEN 0 ELSE 1 END, d.id DESC
         LIMIT 100`
      )
      .all() as BookingDisputeRow[];
  }

  return db
    .prepare(
      `SELECT d.*, u.full_name AS reporter_name, e.name AS equipment_name, b.booking_date
       FROM booking_disputes d
       JOIN users u ON u.id = d.reporter_user_id
       JOIN bookings b ON b.id = d.booking_id
       JOIN equipment e ON e.id = b.equipment_id
       WHERE b.farmer_id = ? OR b.owner_id = ?
       ORDER BY d.id DESC
       LIMIT 50`
    )
    .all(user.id, user.id) as BookingDisputeRow[];
}

/**
 * Resolves, dismisses, or updates investigation notes on a booking dispute as an administrator.
 */
export function resolveDispute(
  disputeId: number,
  adminUserId: number,
  input: { status: "investigating" | "resolved" | "dismissed"; resolution_note: string }
): { ok: true; status: string } {
  const existing = db
    .prepare("SELECT id, booking_id, reporter_user_id FROM booking_disputes WHERE id = ?")
    .get(disputeId) as { id: number; booking_id: number; reporter_user_id: number } | undefined;

  if (!existing) {
    throw new AppError(404, "Booking dispute not found.", "DISPUTE_NOT_FOUND");
  }

  db.prepare(
    `UPDATE booking_disputes
     SET status = ?, resolution_note = ?, resolved_by = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(input.status, input.resolution_note, adminUserId, disputeId);

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'admin')`
  ).run(
    existing.reporter_user_id,
    `Dispute ${input.status}`,
    `Dispute #${disputeId} for Booking #${existing.booking_id}: ${input.resolution_note}`
  );

  recordAuditEvent({
    actorUserId: adminUserId,
    action: "BOOKING_DISPUTE_UPDATED",
    entityType: "booking_dispute",
    entityId: disputeId,
    details: { status: input.status },
  });

  return { ok: true, status: input.status };
}
