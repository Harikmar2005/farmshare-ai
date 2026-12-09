import { Router } from "express";

import { type AuthenticatedRequest, requireAuth, requireRole } from "../auth.ts";
import { asyncHandler } from "../middleware/errorHandler.ts";
import { getOwnerOverview } from "../services/ownerService.ts";

/**
 * Creates the Express router providing owner fleet, booking, and revenue analytics endpoints.
 */
export function createOwnerRouter(): Router {
  const router = Router();

  router.get(
    "/overview",
    requireAuth,
    requireRole("owner", "admin"),
    asyncHandler((req: AuthenticatedRequest, res) => {
      res.json(getOwnerOverview(req.user!.id, req.user!.role));
    })
  );

  return router;
}
