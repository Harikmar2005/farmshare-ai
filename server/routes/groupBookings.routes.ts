import { Router } from "express";

import { type AuthenticatedRequest, requireAuth, requireRole } from "../auth.ts";
import { asyncHandler, validateBody, validateParams } from "../middleware/errorHandler.ts";
import {
  actOnGroupBooking,
  createGroupBooking,
  type CreateGroupBookingInput,
  listGroupBookingsForUser,
  listNearbyFarmersForGroup,
  respondToGroupBooking,
} from "../services/groupBookingService.ts";
import {
  createGroupBookingSchema,
  groupBookingActionSchema,
  groupParticipantRespondSchema,
} from "../validation/extendedSchemas.ts";
import { idParamSchema } from "../validation/schemas.ts";

/**
 * Creates the Express router for community group equipment bookings and farmer invitation discovery.
 */
export function createGroupBookingsRouter(): Router {
  const router = Router();

  router.use("/group-bookings", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get(
    "/farmers/nearby",
    requireAuth,
    requireRole("farmer", "admin"),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const district = typeof req.query.district === "string" ? req.query.district : undefined;
      res.json({ farmers: listNearbyFarmersForGroup(req.user!.id, district) });
    })
  );

  router.get(
    "/group-bookings",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const group_bookings = listGroupBookingsForUser({
        id: req.user!.id,
        role: req.user!.role,
      });
      res.json({ group_bookings });
    })
  );

  router.post(
    "/group-bookings",
    requireAuth,
    requireRole("farmer", "admin"),
    validateBody(createGroupBookingSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const input = req.body as CreateGroupBookingInput;
      const created = createGroupBooking(
        { id: req.user!.id, full_name: req.user!.full_name },
        input
      );
      res.status(201).json(created);
    })
  );

  router.post(
    "/group-bookings/:id/respond",
    requireAuth,
    requireRole("farmer", "admin"),
    validateParams(idParamSchema),
    validateBody(groupParticipantRespondSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { id } = res.locals.params as { id: number };
      const body = req.body as {
        decision: "Accepted" | "Declined" | "Cancelled";
        contribution_inr?: number;
      };
      res.json(respondToGroupBooking(id, { id: req.user!.id }, body));
    })
  );

  router.patch(
    "/group-bookings/:id/status",
    requireAuth,
    validateParams(idParamSchema),
    validateBody(groupBookingActionSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { id } = res.locals.params as { id: number };
      const { action } = req.body as { action: "confirm" | "cancel" };
      res.json(actOnGroupBooking(id, { id: req.user!.id, role: req.user!.role }, action));
    })
  );

  return router;
}
