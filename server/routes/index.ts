import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth, type AuthenticatedRequest } from "../auth.ts";
import { asyncHandler, notFoundHandler } from "../middleware/errorHandler.ts";
import { createAuthRouter } from "./auth.routes.ts";
import { createEquipmentRouter } from "./equipment.routes.ts";
import { createUploadRouter } from "./upload.routes.ts";
import { createAvailabilityRouter } from "./availability.routes.ts";
import { createReviewsRouter } from "./reviews.routes.ts";
import { createBookingsRouter } from "./bookings.routes.ts";
import { createOwnerRouter } from "./owner.routes.ts";
import { createAdminRouter } from "./admin.routes.ts";
import { createAiRouter } from "./ai.routes.ts";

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
      const notifications = db
        .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20")
        .all(req.user!.id);
      res.json({ notifications });
    })
  );

  router.patch(
    "/notifications/read",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.user!.id);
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
