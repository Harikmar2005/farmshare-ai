import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { GroupBookingStatus } from "../types.ts";

export interface GroupRowForAction {
  id: number;
  equipment_id: number;
  organizer_farmer_id: number;
  owner_id: number;
  booking_date: string;
  min_participants: number;
  status: GroupBookingStatus;
}

/** Verifies whether an equipment date is free across blocks, solo bookings, and group reservations. */
export function checkEquipmentFreeForGroup(
  equipmentId: number,
  bookingDate: string
): string | null {
  const blocked = db
    .prepare(
      "SELECT reason FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?"
    )
    .get(equipmentId, bookingDate) as { reason: string } | undefined;
  if (blocked) return `Date ${bookingDate} is unavailable (${blocked.reason}).`;

  const soloOverlap = db
    .prepare(
      "SELECT id FROM bookings WHERE equipment_id = ? AND booking_date = ? AND status IN ('Pending', 'Accepted')"
    )
    .get(equipmentId, bookingDate);
  if (soloOverlap) return `Date ${bookingDate} already has an active single booking.`;

  const groupOverlap = db
    .prepare(
      "SELECT id FROM group_bookings WHERE equipment_id = ? AND booking_date = ? AND status IN ('Ready', 'Confirmed')"
    )
    .get(equipmentId, bookingDate);
  if (groupOverlap)
    return `Date ${bookingDate} already has a ready or confirmed group reservation.`;

  return null;
}

/** Cancels a group booking inside a transaction if caller role and state permit cancellation. */
export function cancelGroupTx(
  group: GroupRowForAction,
  actor: { id: number; role: "farmer" | "owner" | "admin" }
): { ok: true; status: GroupBookingStatus } {
  const isOrganizer = actor.id === group.organizer_farmer_id;
  const isOwner = actor.id === group.owner_id;
  const isAdmin = actor.role === "admin";
  if (!isOrganizer && !isOwner && !isAdmin) {
    throw new AppError(403, "Not authorized to cancel this group booking.", "FORBIDDEN");
  }
  if (group.status === "Confirmed" && isOrganizer && !isAdmin) {
    throw new AppError(
      409,
      "Confirmed group bookings require owner or admin cancellation.",
      "INVALID_GROUP_STATE"
    );
  }
  if (group.status === "Cancelled" || group.status === "Expired") {
    throw new AppError(409, `Group booking is already ${group.status}.`, "INVALID_GROUP_STATE");
  }
  db.prepare(
    "UPDATE group_bookings SET status = 'Cancelled', updated_at = datetime('now') WHERE id = ?"
  ).run(group.id);
  return { ok: true, status: "Cancelled" };
}

/** Confirms a group booking inside a transaction after checking quorum and hard booking conflicts. */
export function confirmGroupTx(
  group: GroupRowForAction,
  actor: { id: number; role: "farmer" | "owner" | "admin" }
): { ok: true; status: GroupBookingStatus } {
  if (actor.id !== group.owner_id && actor.role !== "admin") {
    throw new AppError(
      403,
      "Only the equipment owner or admin can confirm a group booking.",
      "FORBIDDEN"
    );
  }
  const acceptedRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM group_booking_participants WHERE group_booking_id = ? AND status = 'Accepted'"
    )
    .get(group.id) as { cnt: number };

  if (acceptedRow.cnt < group.min_participants) {
    throw new AppError(
      409,
      `Cannot confirm until at least ${group.min_participants} farmers accept (${acceptedRow.cnt} accepted so far).`,
      "GROUP_QUORUM_NOT_MET"
    );
  }

  const hardBlock = db
    .prepare(
      `SELECT 1 FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?
       UNION ALL SELECT 1 FROM bookings WHERE equipment_id = ? AND booking_date = ? AND status IN ('Pending', 'Accepted')
       UNION ALL SELECT 1 FROM group_bookings WHERE equipment_id = ? AND booking_date = ? AND id != ? AND status IN ('Ready', 'Confirmed')`
    )
    .get(
      group.equipment_id,
      group.booking_date,
      group.equipment_id,
      group.booking_date,
      group.equipment_id,
      group.booking_date,
      group.id
    );

  if (hardBlock) {
    throw new AppError(
      409,
      `Date ${group.booking_date} is no longer free for group confirmation.`,
      "GROUP_BOOKING_CONFLICT"
    );
  }

  db.prepare(
    "UPDATE group_bookings SET status = 'Confirmed', updated_at = datetime('now') WHERE id = ?"
  ).run(group.id);
  return { ok: true, status: "Confirmed" };
}
