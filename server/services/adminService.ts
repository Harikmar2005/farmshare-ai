import { db } from "../db.ts";
import { invalidateEquipmentCaches } from "../lib/cache.ts";
import { AppError } from "../middleware/errorHandler.ts";
import { listRecentAuditLogs, recordAuditEvent } from "./auditService.ts";
import { listDisputesForUser } from "./disputeService.ts";

/**
 * Queries aggregate platform counts, paginated management lists, and category breakdown for admins.
 */
export function getAdminOverview(page: number, limit: number) {
  const offset = (page - 1) * limit;

  const totalFarmers = (
    db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'farmer'").get() as { c: number }
  ).c;
  const totalOwners = (
    db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'owner'").get() as { c: number }
  ).c;
  const totalEquipment = (db.prepare("SELECT COUNT(*) AS c FROM equipment").get() as { c: number })
    .c;
  const totalBookings = (db.prepare("SELECT COUNT(*) AS c FROM bookings").get() as { c: number }).c;
  const pendingVerificationsCount = (
    db.prepare("SELECT COUNT(*) AS c FROM owner_verification WHERE status = 'pending'").get() as {
      c: number;
    }
  ).c;
  const openReportsCount = (
    db.prepare("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").get() as { c: number }
  ).c;

  const users = db
    .prepare(
      `SELECT id, full_name, email, phone, role, is_demo, is_active, created_at
       FROM users ORDER BY id DESC LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const verifications = db
    .prepare(
      `SELECT ov.*, u.full_name, u.email, op.business_name, op.district
       FROM owner_verification ov
       JOIN users u ON u.id = ov.owner_user_id
       LEFT JOIN owner_profiles op ON op.user_id = ov.owner_user_id
       ORDER BY CASE WHEN ov.status = 'pending' THEN 0 ELSE 1 END, ov.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const reports = db
    .prepare(
      `SELECT r.*, e.name AS equipment_name, e.district, u.full_name AS reporter_name
       FROM reports r
       JOIN equipment e ON e.id = r.equipment_id
       JOIN users u ON u.id = r.reporter_user_id
       ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const equipment = db
    .prepare(
      `SELECT e.id, e.name, e.district, e.price_per_hour, e.status, e.is_available, e.is_demo,
              e.doc_reference, e.doc_verification_status,
              c.name AS category_name, u.full_name AS owner_name
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       JOIN users u ON u.id = e.owner_id
       ORDER BY e.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const bookings = db
    .prepare(
      `SELECT b.*, e.name AS equipment_name, f.full_name AS farmer_name, o.full_name AS owner_name
       FROM bookings b
       JOIN equipment e ON e.id = b.equipment_id
       JOIN users f ON f.id = b.farmer_id
       JOIN users o ON o.id = b.owner_id
       ORDER BY b.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const categoryBreakdown = db
    .prepare(
      `SELECT c.name, COUNT(e.id) AS count
       FROM equipment_categories c
       LEFT JOIN equipment e ON e.category_id = c.id
       GROUP BY c.id`
    )
    .all();

  const disputes = listDisputesForUser({ id: 0, role: "admin" });
  const auditLogs = listRecentAuditLogs(40);
  const openDisputesCount = disputes.filter(
    (d) => d.status === "open" || d.status === "investigating"
  ).length;

  return {
    stats: {
      total_farmers: totalFarmers,
      total_owners: totalOwners,
      total_equipment: totalEquipment,
      total_bookings: totalBookings,
      pending_verifications: pendingVerificationsCount,
      open_reports: openReportsCount,
      open_disputes: openDisputesCount,
    },
    users,
    verifications,
    reports,
    disputes,
    audit_logs: auditLogs,
    equipment,
    bookings,
    category_breakdown: categoryBreakdown,
    pagination: { page, limit },
  };
}

/**
 * Approves or rejects an equipment owner's verification record and notifies the owner.
 */
export function reviewOwnerVerification(
  ownerUserId: number,
  reviewerId: number,
  decision: "approved" | "rejected"
) {
  const existing = db
    .prepare("SELECT id FROM owner_verification WHERE owner_user_id = ?")
    .get(ownerUserId);

  if (!existing) {
    throw new AppError(404, "Owner verification record not found.", "VERIFICATION_NOT_FOUND");
  }

  const profileStatus = decision === "approved" ? "verified" : "rejected";
  db.prepare(
    `UPDATE owner_verification
     SET status = ?, reviewed_by = ?, reviewed_at = datetime('now')
     WHERE owner_user_id = ?`
  ).run(decision, reviewerId, ownerUserId);

  db.prepare("UPDATE owner_profiles SET verification_status = ? WHERE user_id = ?").run(
    profileStatus,
    ownerUserId
  );

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'admin')`
  ).run(
    ownerUserId,
    decision === "approved" ? "Owner Account Verified" : "Verification Update",
    decision === "approved"
      ? "Your FarmShare AI equipment owner account has been verified."
      : "Your owner verification submission requires review. Please contact support."
  );

  recordAuditEvent({
    actorUserId: reviewerId,
    action: "OWNER_VERIFICATION_REVIEWED",
    entityType: "owner_verification",
    entityId: ownerUserId,
    details: { decision, profileStatus },
  });
  invalidateEquipmentCaches();
  return { ok: true, verification_status: profileStatus };
}

/**
 * Updates a moderation report status and optionally flags the associated equipment listing.
 */
export function resolveReport(
  reportId: number,
  status: "open" | "resolved" | "dismissed",
  flagEquipment?: boolean
) {
  const report = db.prepare("SELECT equipment_id FROM reports WHERE id = ?").get(reportId) as
    { equipment_id: number } | undefined;

  if (!report) {
    throw new AppError(404, "Report not found.", "REPORT_NOT_FOUND");
  }

  db.prepare("UPDATE reports SET status = ? WHERE id = ?").run(status, reportId);
  if (flagEquipment) {
    db.prepare("UPDATE equipment SET status = 'flagged' WHERE id = ?").run(report.equipment_id);
    invalidateEquipmentCaches();
  }

  return { ok: true };
}

/**
 * Activates or deactivates a user account, revoking active JWT sessions upon deactivation.
 */
export function setUserActiveStatus(targetUserId: number, adminUserId: number, isActive: boolean) {
  if (targetUserId === adminUserId && !isActive) {
    throw new AppError(
      400,
      "Admins cannot deactivate their own active session account.",
      "SELF_DEACTIVATION_BLOCKED"
    );
  }

  const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(targetUserId);
  if (!existing) {
    throw new AppError(404, "User not found.", "USER_NOT_FOUND");
  }

  if (!isActive) {
    db.prepare(
      "UPDATE users SET is_active = 0, token_version = token_version + 1 WHERE id = ?"
    ).run(targetUserId);
  } else {
    db.prepare("UPDATE users SET is_active = 1 WHERE id = ?").run(targetUserId);
  }

  recordAuditEvent({
    actorUserId: adminUserId,
    action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entityType: "user",
    entityId: targetUserId,
    details: { is_active: isActive },
  });
  invalidateEquipmentCaches();
  return { ok: true, is_active: isActive };
}

/**
 * Updates moderation status on an equipment listing (`active`, `paused`, or `flagged`).
 */
export function setEquipmentModerationStatus(
  equipmentId: number,
  status: "active" | "paused" | "flagged",
  adminUserId?: number
) {
  const existing = db.prepare("SELECT id FROM equipment WHERE id = ?").get(equipmentId);
  if (!existing) {
    throw new AppError(404, "Equipment listing not found.", "EQUIPMENT_NOT_FOUND");
  }

  db.prepare("UPDATE equipment SET status = ? WHERE id = ?").run(status, equipmentId);
  recordAuditEvent({
    actorUserId: adminUserId ?? null,
    action: "EQUIPMENT_MODERATION_UPDATED",
    entityType: "equipment",
    entityId: equipmentId,
    details: { status },
  });
  invalidateEquipmentCaches();
  return { ok: true, status };
}

/**
 * Approves or rejects submitted equipment registration documents as an administrator.
 */
export function reviewEquipmentDocVerification(
  equipmentId: number,
  adminUserId: number,
  decision: "verified" | "rejected"
) {
  const eq = db
    .prepare("SELECT id, owner_id, name FROM equipment WHERE id = ?")
    .get(equipmentId) as { id: number; owner_id: number; name: string } | undefined;
  if (!eq) {
    throw new AppError(404, "Equipment listing not found.", "EQUIPMENT_NOT_FOUND");
  }

  db.prepare("UPDATE equipment SET doc_verification_status = ? WHERE id = ?").run(
    decision,
    equipmentId
  );
  db.prepare(
    "INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'admin')"
  ).run(
    eq.owner_id,
    `Equipment Document ${decision === "verified" ? "Verified" : "Rejected"}`,
    `Verification status for ${eq.name} document is now ${decision}.`
  );
  recordAuditEvent({
    actorUserId: adminUserId,
    action: "EQUIPMENT_DOC_REVIEWED",
    entityType: "equipment",
    entityId: equipmentId,
    details: { decision },
  });
  invalidateEquipmentCaches();
  return { ok: true, doc_verification_status: decision };
}
