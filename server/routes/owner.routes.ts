import { Router } from "express";

import {
  type AuthenticatedRequest,
  getAuthenticatedUser,
  requireAuth,
  requireRole,
} from "../auth.ts";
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
      const user = getAuthenticatedUser(req);
      res.json(getOwnerOverview(user.id, user.role));
    })
  );

  return router;
}
