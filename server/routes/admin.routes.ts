import { Router } from "express";

import { type AuthenticatedRequest, requireAuth, requireRole } from "../auth.ts";
import {
  asyncHandler,
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/errorHandler.ts";
import {
  getAdminOverview,
  resolveReport,
  reviewOwnerVerification,
  setEquipmentModerationStatus,
  setUserActiveStatus,
} from "../services/adminService.ts";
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
 * Creates the Express router for platform administration, owner verification, and moderation endpoints.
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

  router.patch(
    "/verifications/:ownerUserId",
    validateParams(ownerUserIdParamSchema),
    validateBody(adminVerificationSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { ownerUserId } = res.locals.params as { ownerUserId: number };
      const { decision } = req.body as { decision: "approved" | "rejected" };
      res.json(reviewOwnerVerification(ownerUserId, req.user!.id, decision));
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
    "/users/:id/status",
    validateParams(idParamSchema),
    validateBody(adminUserStatusSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { id } = res.locals.params as { id: number };
      const { is_active } = req.body as { is_active: boolean };
      res.json(setUserActiveStatus(id, req.user!.id, is_active));
    })
  );

  router.patch(
    "/equipment/:id/status",
    validateParams(idParamSchema),
    validateBody(adminEquipmentStatusSchema),
    asyncHandler((req, res) => {
      const { id } = res.locals.params as { id: number };
      const { status } = req.body as { status: "active" | "paused" | "flagged" };
      res.json(setEquipmentModerationStatus(id, status));
    })
  );

  return router;
}
