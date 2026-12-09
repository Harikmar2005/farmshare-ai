import { Router } from "express";

import { type AuthenticatedRequest, requireAuth, requireRole } from "../auth.ts";
import { asyncHandler, validateBody, validateParams } from "../middleware/errorHandler.ts";
import { updateEquipmentAvailability } from "../services/equipmentService.ts";
import { availabilitySchema, idParamSchema } from "../validation/schemas.ts";

/**
 * Creates the Express router handling equipment calendar availability blocking.
 */
export function createAvailabilityRouter(): Router {
  const router = Router();

  router.post(
    "/equipment/:id/availability",
    requireAuth,
    requireRole("owner", "admin"),
    validateParams(idParamSchema),
    validateBody(availabilitySchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { id } = res.locals.params as { id: number };
      const body = req.body as { blocked_date: string; reason?: string; unblock?: boolean };
      updateEquipmentAvailability(id, { id: req.user!.id, role: req.user!.role }, body);
      res.json({ ok: true });
    })
  );

  return router;
}
