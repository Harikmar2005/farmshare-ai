import { Router } from "express";

import { type AuthenticatedRequest, requireAuth } from "../auth.ts";
import { asyncHandler, notFoundHandler } from "../middleware/errorHandler.ts";
import {
  listUserNotifications,
  markUserNotificationsRead,
} from "../services/notificationService.ts";
import { createAdminRouter } from "./admin.routes.ts";
import { createAiRouter } from "./ai.routes.ts";
import { createAuthRouter } from "./auth.routes.ts";
import { createAvailabilityRouter } from "./availability.routes.ts";
import { createBookingsRouter } from "./bookings.routes.ts";
import { createEquipmentRouter } from "./equipment.routes.ts";
import { createOwnerRouter } from "./owner.routes.ts";
import { createReviewsRouter } from "./reviews.routes.ts";
import { createUploadRouter } from "./upload.routes.ts";

/**
 * Mounts all FarmShare AI REST API sub-routers and notification endpoints under /api.
 */
export function createApiRouter(): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ ok: true, service: "FarmShare AI API" });
  });

  router.get(
    "/notifications",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      res.json({ notifications: listUserNotifications(req.user!.id) });
    })
  );

  router.patch(
    "/notifications/read",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      markUserNotificationsRead(req.user!.id);
      res.json({ ok: true });
    })
  );

  router.use("/auth", createAuthRouter());
  router.use("/", createEquipmentRouter());
  router.use("/", createUploadRouter());
  router.use("/", createAvailabilityRouter());
  router.use("/", createReviewsRouter());
  router.use("/", createBookingsRouter());
  router.use("/owner", createOwnerRouter());
  router.use("/admin", createAdminRouter());
  router.use("/ai", createAiRouter());

  router.use(notFoundHandler);

  return router;
}
