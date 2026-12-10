import { Router } from "express";

import { type AuthenticatedRequest, getAuthenticatedUser, requireAuth } from "../auth.ts";
import { asyncHandler, notFoundHandler, validateQuery } from "../middleware/errorHandler.ts";
import {
  listUserNotifications,
  markUserNotificationsRead,
} from "../services/notificationService.ts";
import { getWeatherContext } from "../services/weatherService.ts";
import { weatherQuerySchema } from "../validation/extendedSchemas.ts";
import { createAdminRouter } from "./admin.routes.ts";
import { createAiRouter } from "./ai.routes.ts";
import { createAuthRouter } from "./auth.routes.ts";
import { createAvailabilityRouter } from "./availability.routes.ts";
import { createBookingsRouter } from "./bookings.routes.ts";
import { createEquipmentRouter } from "./equipment.routes.ts";
import { createGroupBookingsRouter } from "./groupBookings.routes.ts";
import { createOwnerRouter } from "./owner.routes.ts";
import { createReviewsRouter } from "./reviews.routes.ts";
import { createUploadRouter } from "./upload.routes.ts";

/**
 * Mounts all FarmShare AI REST API sub-routers, weather advisory, and notification endpoints under /api.
 */
export function createApiRouter(): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ ok: true, service: "FarmShare AI API" });
  });

  router.get(
    "/weather",
    validateQuery(weatherQuerySchema),
    asyncHandler(async (_req, res) => {
      const { district, date } = res.locals.query as { district: string; date?: string };
      const targetDate = date || new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const advisory = await getWeatherContext(district, targetDate);
      res.json(advisory);
    })
  );

  router.get(
    "/notifications",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      res.json({ notifications: listUserNotifications(user.id) });
    })
  );

  router.patch(
    "/notifications/read",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      markUserNotificationsRead(user.id);
      res.json({ ok: true });
    })
  );

  router.use("/auth", createAuthRouter());
  router.use("/", createEquipmentRouter());
  router.use("/", createUploadRouter());
  router.use("/", createAvailabilityRouter());
  router.use("/", createReviewsRouter());
  router.use("/", createBookingsRouter());
  router.use("/", createGroupBookingsRouter());
  router.use("/owner", createOwnerRouter());
  router.use("/admin", createAdminRouter());
  router.use("/ai", createAiRouter());

  router.use(notFoundHandler);

  return router;
}
