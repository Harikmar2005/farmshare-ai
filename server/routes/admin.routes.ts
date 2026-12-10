import { Router } from "express";

import {
  type AuthenticatedRequest,
  getAuthenticatedUser,
  requireAuth,
  requireRole,
} from "../auth.ts";
import {
  asyncHandler,
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/errorHandler.ts";
import {
  getAdminOverview,
  resolveReport,
  reviewEquipmentDocVerification,
  reviewOwnerVerification,
  setEquipmentModerationStatus,
  setUserActiveStatus,
} from "../services/adminService.ts";
import { listRecentAuditLogs } from "../services/auditService.ts";
import { resolveDispute } from "../services/disputeService.ts";
import {
  adminEquipmentDocReviewSchema,
  auditLogsQuerySchema,
  resolveDisputeSchema,
} from "../validation/extendedSchemas.ts";
import {
  adminEquipmentStatusSchema,
  adminOverviewQuerySchema,
  adminReportSchema,
  adminUserStatusSchema,
  adminVerificationSchema,
  idParamSchema,
  ownerUserIdParamSchema,
} from "../validation/schemas.ts";

/**
 * Creates the Express router for platform administration, owner verification, disputes, and audit endpoints.
 */
export function createAdminRouter(): Router {
  const router = Router();

  router.use(requireAuth, requireRole("admin"));

  router.get(
    "/overview",
    validateQuery(adminOverviewQuerySchema),
    asyncHandler((_req, res) => {
      const { page, limit } = res.locals.query as { page: number; limit: number };
      res.json(getAdminOverview(page, limit));
    })
  );

  router.get(
    "/audit-logs",
    validateQuery(auditLogsQuerySchema),
    asyncHandler((_req, res) => {
      const { limit } = res.locals.query as { limit: number };
      res.json({ audit_logs: listRecentAuditLogs(limit) });
    })
  );

  router.patch(
    "/verifications/:ownerUserId",
    validateParams(ownerUserIdParamSchema),
    validateBody(adminVerificationSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { ownerUserId } = res.locals.params as { ownerUserId: number };
      const { decision } = req.body as { decision: "approved" | "rejected" };
      res.json(reviewOwnerVerification(ownerUserId, user.id, decision));
    })
  );

  router.patch(
    "/reports/:id",
    validateParams(idParamSchema),
    validateBody(adminReportSchema),
    asyncHandler((req, res) => {
      const { id: reportId } = res.locals.params as { id: number };
      const { status, flagEquipment } = req.body as {
        status: "open" | "resolved" | "dismissed";
        flagEquipment?: boolean;
      };
      res.json(resolveReport(reportId, status, flagEquipment));
    })
  );

  router.patch(
    "/disputes/:id",
    validateParams(idParamSchema),
    validateBody(resolveDisputeSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id: disputeId } = res.locals.params as { id: number };
      const body = req.body as {
        status: "investigating" | "resolved" | "dismissed";
        resolution_note: string;
      };
      res.json(resolveDispute(disputeId, user.id, body));
    })
  );

  router.patch(
    "/users/:id/status",
    validateParams(idParamSchema),
    validateBody(adminUserStatusSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id } = res.locals.params as { id: number };
      const { is_active } = req.body as { is_active: boolean };
      res.json(setUserActiveStatus(id, user.id, is_active));
    })
  );

  router.patch(
    "/equipment/:id/status",
    validateParams(idParamSchema),
    validateBody(adminEquipmentStatusSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id } = res.locals.params as { id: number };
      const { status } = req.body as { status: "active" | "paused" | "flagged" };
      res.json(setEquipmentModerationStatus(id, status, user.id));
    })
  );

  router.patch(
    "/equipment/:id/verification",
    validateParams(idParamSchema),
    validateBody(adminEquipmentDocReviewSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id } = res.locals.params as { id: number };
      const { decision } = req.body as { decision: "verified" | "rejected" };
      res.json(reviewEquipmentDocVerification(id, user.id, decision));
    })
  );

  return router;
}
