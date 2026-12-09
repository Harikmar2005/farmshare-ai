import { calculateRentalCostBreakdown } from "../../shared/costEstimator.ts";
import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { GroupBookingStatus } from "../types.ts";
import { recordAuditEvent } from "./auditService.ts";
import {
  cancelGroupTx,
  checkEquipmentFreeForGroup,
  confirmGroupTx,
  type GroupRowForAction,
} from "./groupBookingHelpers.ts";

export { listGroupBookingsForUser, listNearbyFarmersForGroup } from "./groupBookingQueries.ts";

export interface CreateGroupBookingInput {
  equipment_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  fulfillment: "Pickup" | "Delivery";
  delivery_village?: string;
  intended_use?: string;
  min_participants: number;
  participant_farmer_ids: number[];
  include_operator?: boolean;
  include_fuel?: boolean;
  estimated_distance_km?: number;
  notes?: string;
}

/**
 * Creates a community group equipment rental with share calculations and overlap conflict checks.
 */
export function createGroupBooking(
  organizer: { id: number; full_name: string },
  input: CreateGroupBookingInput
) {
  const equip = db
    .prepare(
      `SELECT e.*, c.slug AS category_slug
       FROM equipment e JOIN equipment_categories c ON c.id = e.category_id
       WHERE e.id = ? AND e.status = 'active'`
    )
    .get(input.equipment_id) as
    | {
        id: number;
        owner_id: number;
        name: string;
        category_slug: string;
        price_per_hour: number;
        price_per_day: number;
        is_available: number;
      }
    | undefined;

  if (!equip) {
    throw new AppError(404, "Equipment listing not found or inactive.", "EQUIPMENT_NOT_FOUND");
  }
  if (equip.owner_id === organizer.id) {
    throw new AppError(
      400,
      "Owners cannot start farmer group bookings on own machinery.",
      "SELF_BOOKING_NOT_ALLOWED"
    );
  }
  if (!equip.is_available) {
    throw new AppError(409, "This equipment is currently paused by its owner.", "EQUIPMENT_PAUSED");
  }

  const invitedIds = Array.from(new Set(input.participant_farmer_ids)).filter(
    (id) => id !== organizer.id && id !== equip.owner_id
  );
  const participantCount = Math.max(input.min_participants, invitedIds.length + 1);
  const breakdown = calculateRentalCostBreakdown({
    name: equip.name,
    category_slug: equip.category_slug,
    price_per_hour: equip.price_per_hour,
    price_per_day: equip.price_per_day,
    duration_type: input.duration_type,
    duration_value: input.duration_value,
    fulfillment: input.fulfillment,
    distance_km: input.estimated_distance_km ?? 8,
    include_operator: Boolean(input.include_operator),
    include_fuel: Boolean(input.include_fuel),
    participant_count: participantCount,
  });

  const txResult = db.transaction(() => {
    const conflictMsg = checkEquipmentFreeForGroup(equip.id, input.booking_date);
    if (conflictMsg) return { ok: false as const, msg: conflictMsg };

    const sharePerFarmer = Math.ceil(breakdown.total_estimated_inr / participantCount);
    const info = db
      .prepare(
        `INSERT INTO group_bookings (
          equipment_id, organizer_farmer_id, owner_id, booking_date, duration_type, duration_value,
          estimated_total, cost_breakdown_json, fulfillment, delivery_village, intended_use,
          min_participants, notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open')`
      )
      .run(
        equip.id,
        organizer.id,
        equip.owner_id,
        input.booking_date,
        input.duration_type,
        input.duration_value,
        breakdown.total_estimated_inr,
        JSON.stringify(breakdown),
        input.fulfillment,
        input.fulfillment === "Delivery" ? input.delivery_village?.trim() || null : null,
        input.intended_use || "Land preparation",
        input.min_participants,
        input.notes || ""
      );

    const groupId = Number(info.lastInsertRowid);
    const insertPart = db.prepare(
      `INSERT INTO group_booking_participants (
        group_booking_id, farmer_id, allocated_share_inr, contribution_inr, status, responded_at
      ) VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertPart.run(
      groupId,
      organizer.id,
      sharePerFarmer,
      sharePerFarmer,
      "Accepted",
      new Date().toISOString()
    );

    const validFarmers = invitedIds.length
      ? (db
          .prepare(
            `SELECT id FROM users WHERE role = 'farmer' AND is_active = 1 AND id IN (${invitedIds.map(() => "?").join(",")})`
          )
          .all(...invitedIds) as Array<{ id: number }>)
      : [];

    for (const f of validFarmers) {
      insertPart.run(groupId, f.id, sharePerFarmer, 0, "Invited", null);
      db.prepare(
        "INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'booking')"
      ).run(
        f.id,
        "Group Equipment Invitation",
        `${organizer.full_name} invited you to share ${equip.name} on ${input.booking_date} (Est. share ₹${sharePerFarmer}).`
      );
    }

    return { ok: true as const, id: groupId, sharePerFarmer };
  })();

  if (!txResult.ok) {
    throw new AppError(409, txResult.msg, "GROUP_BOOKING_CONFLICT");
  }

  recordAuditEvent({
    actorUserId: organizer.id,
    action: "GROUP_BOOKING_CREATED",
    entityType: "group_booking",
    entityId: txResult.id,
    details: { equipment_id: equip.id, booking_date: input.booking_date },
  });

  return {
    id: txResult.id,
    status: "Open" as GroupBookingStatus,
    estimated_total: breakdown.total_estimated_inr,
    per_participant_share_inr: txResult.sharePerFarmer,
    cost_breakdown: breakdown,
  };
}

/** Allows an invited or nearby farmer to accept, join, decline, or withdraw from a group booking. */
export function respondToGroupBooking(
  groupBookingId: number,
  farmer: { id: number },
  input: { decision: "Accepted" | "Declined" | "Cancelled"; contribution_inr?: number }
) {
  const result = db.transaction(() => {
    const group = db.prepare("SELECT * FROM group_bookings WHERE id = ?").get(groupBookingId) as
      | {
          id: number;
          min_participants: number;
          estimated_total: number;
          status: GroupBookingStatus;
        }
      | undefined;

    if (!group) throw new AppError(404, "Group booking not found.", "GROUP_BOOKING_NOT_FOUND");
    if (
      group.status === "Confirmed" ||
      group.status === "Cancelled" ||
      group.status === "Expired"
    ) {
      throw new AppError(409, `Group booking is already ${group.status}.`, "INVALID_GROUP_STATE");
    }

    const existingPart = db
      .prepare(
        "SELECT id, allocated_share_inr FROM group_booking_participants WHERE group_booking_id = ? AND farmer_id = ?"
      )
      .get(groupBookingId, farmer.id) as { id: number; allocated_share_inr: number } | undefined;

    const defaultShare = Math.ceil(group.estimated_total / Math.max(2, group.min_participants));
    const shareAmount = input.contribution_inr ?? existingPart?.allocated_share_inr ?? defaultShare;
    const contribAmount = input.decision === "Accepted" ? shareAmount : 0;

    if (existingPart) {
      db.prepare(
        `UPDATE group_booking_participants
         SET status = ?, contribution_inr = ?, responded_at = datetime('now')
         WHERE id = ?`
      ).run(input.decision, contribAmount, existingPart.id);
    } else {
      if (input.decision !== "Accepted") {
        throw new AppError(403, "Only participating farmers can decline or withdraw.", "FORBIDDEN");
      }
      db.prepare(
        `INSERT INTO group_booking_participants (
          group_booking_id, farmer_id, allocated_share_inr, contribution_inr, status, responded_at
        ) VALUES (?, ?, ?, ?, 'Accepted', datetime('now'))`
      ).run(groupBookingId, farmer.id, defaultShare, contribAmount);
    }

    const acceptedRow = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM group_booking_participants WHERE group_booking_id = ? AND status = 'Accepted'"
      )
      .get(groupBookingId) as { cnt: number };

    const nextStatus: GroupBookingStatus =
      acceptedRow.cnt >= group.min_participants ? "Ready" : "Open";

    db.prepare(
      "UPDATE group_bookings SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextStatus, groupBookingId);

    return { ok: true, group_status: nextStatus, accepted_count: acceptedRow.cnt };
  })();

  recordAuditEvent({
    actorUserId: farmer.id,
    action: "GROUP_BOOKING_PARTICIPANT_RESPOND",
    entityType: "group_booking",
    entityId: groupBookingId,
    details: { decision: input.decision, next_status: result.group_status },
  });

  return result;
}

/** Confirms (owner/admin once Ready) or cancels (organizer/owner/admin) a group booking atomically. */
export function actOnGroupBooking(
  groupBookingId: number,
  actor: { id: number; role: "farmer" | "owner" | "admin" },
  action: "confirm" | "cancel"
) {
  const outcome = db.transaction(() => {
    const group = db.prepare("SELECT * FROM group_bookings WHERE id = ?").get(groupBookingId) as
      GroupRowForAction | undefined;

    if (!group) throw new AppError(404, "Group booking not found.", "GROUP_BOOKING_NOT_FOUND");
    return action === "cancel" ? cancelGroupTx(group, actor) : confirmGroupTx(group, actor);
  })();

  recordAuditEvent({
    actorUserId: actor.id,
    action: action === "confirm" ? "GROUP_BOOKING_CONFIRMED" : "GROUP_BOOKING_CANCELLED",
    entityType: "group_booking",
    entityId: groupBookingId,
    details: { status: outcome.status },
  });

  return outcome;
}
