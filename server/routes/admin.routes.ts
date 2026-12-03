import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../auth.ts";
import { AppError, asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import {
  adminVerificationSchema,
  adminReportSchema,
  adminUserStatusSchema,
  adminEquipmentStatusSchema,
} from "../validation/schemas.ts";

export function createAdminRouter(): Router {
  const router = Router();

  router.use(requireAuth, requireRole("admin"));

  router.get(
    "/overview",
    asyncHandler((req, res) => {
      const limit = Math.min(200, Math.max(1, Math.floor(Number(req.query.limit || 100))));
      const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
      const offset = (page - 1) * limit;

      const totalFarmers = (
        db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'farmer'").get() as { c: number }
      ).c;
      const totalOwners = (
        db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'owner'").get() as { c: number }
      ).c;
      const totalEquipment = (
        db.prepare("SELECT COUNT(*) AS c FROM equipment").get() as { c: number }
      ).c;
      const totalBookings = (
        db.prepare("SELECT COUNT(*) AS c FROM bookings").get() as { c: number }
      ).c;
      const pendingVerificationsCount = (
        db
          .prepare("SELECT COUNT(*) AS c FROM owner_verification WHERE status = 'pending'")
          .get() as { c: number }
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

      res.json({
        stats: {
          total_farmers: totalFarmers,
          total_owners: totalOwners,
          total_equipment: totalEquipment,
          total_bookings: totalBookings,
          pending_verifications: pendingVerificationsCount,
          open_reports: openReportsCount,
        },
        users,
        verifications,
        reports,
        equipment,
        bookings,
        category_breakdown: categoryBreakdown,
        pagination: { page, limit },
      });
    })
  );

  router.patch(
    "/verifications/:ownerUserId",
    validateBody(adminVerificationSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const ownerUserId = Number(req.params.ownerUserId);
      if (!Number.isInteger(ownerUserId) || ownerUserId <= 0) {
        throw new AppError(400, "Invalid owner user ID.", "INVALID_ID");
      }

      const { decision } = req.body as { decision: "approved" | "rejected" };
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
      ).run(decision, req.user!.id, ownerUserId);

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

      res.json({ ok: true, verification_status: profileStatus });
    })
  );

  router.patch(
    "/reports/:id",
    validateBody(adminReportSchema),
    asyncHandler((req, res) => {
      const reportId = Number(req.params.id);
      if (!Number.isInteger(reportId) || reportId <= 0) {
        throw new AppError(400, "Invalid report ID.", "INVALID_ID");
      }

      const { status, flagEquipment } = req.body as {
        status: "open" | "resolved" | "dismissed";
        flagEquipment?: boolean;
      };

      const report = db
        .prepare("SELECT equipment_id FROM reports WHERE id = ?")
        .get(reportId) as { equipment_id: number } | undefined;

      if (!report) {
        throw new AppError(404, "Report not found.", "REPORT_NOT_FOUND");
      }

      db.prepare("UPDATE reports SET status = ? WHERE id = ?").run(status, reportId);
      if (flagEquipment) {
        db.prepare("UPDATE equipment SET status = 'flagged' WHERE id = ?").run(report.equipment_id);
      }

      res.json({ ok: true });
    })
  );

  router.patch(
    "/users/:id/status",
    validateBody(adminUserStatusSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, "Invalid user ID.", "INVALID_ID");
      }

      const { is_active } = req.body as { is_active: boolean };
      if (id === req.user!.id && !is_active) {
        throw new AppError(
          400,
          "Admins cannot deactivate their own active session account.",
          "SELF_DEACTIVATION_BLOCKED"
        );
      }

      const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(id);
      if (!existing) {
        throw new AppError(404, "User not found.", "USER_NOT_FOUND");
      }

      db.prepare("UPDATE users SET is_active = ? WHERE id = ?").run(is_active ? 1 : 0, id);
      res.json({ ok: true, is_active });
    })
  );

  router.patch(
    "/equipment/:id/status",
    validateBody(adminEquipmentStatusSchema),
    asyncHandler((req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, "Invalid equipment ID.", "INVALID_ID");
      }

      const { status } = req.body as { status: "active" | "paused" | "flagged" };
      const existing = db.prepare("SELECT id FROM equipment WHERE id = ?").get(id);
      if (!existing) {
        throw new AppError(404, "Equipment listing not found.", "EQUIPMENT_NOT_FOUND");
      }

      db.prepare("UPDATE equipment SET status = ? WHERE id = ?").run(status, id);
      res.json({ ok: true, status });
    })
  );

  return router;
}
