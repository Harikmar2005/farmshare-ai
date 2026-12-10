import { Router } from "express";

import {
  type AuthenticatedRequest,
  getAuthenticatedUser,
  requireAuth,
  requireRole,
} from "../auth.ts";
import { asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import { createEquipmentReport, createReview } from "../services/equipmentService.ts";
import { reportSchema, reviewSchema } from "../validation/schemas.ts";

/**
 * Creates the Express router handling equipment reviews and listing moderation reports.
 */
export function createReviewsRouter(): Router {
  const router = Router();

  router.post(
    "/reviews",
    requireAuth,
    requireRole("farmer"),
    validateBody(reviewSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const body = req.body as { booking_id: number; rating: number; comment: string };
      createReview(user.id, body);
      res.status(201).json({ ok: true });
    })
  );

  router.post(
    "/reports",
    requireAuth,
    validateBody(reportSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const body = req.body as { equipment_id: number; reason: string; details?: string };
      createEquipmentReport(user.id, body);
      res.status(201).json({ ok: true });
    })
  );

  return router;
}
