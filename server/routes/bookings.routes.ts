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
  createBooking,
  type CreateBookingInput,
  getBookingById,
  listBookingsForUser,
  updateBookingStatus,
} from "../services/bookingService.ts";
import { createBookingDispute, listDisputesForUser } from "../services/disputeService.ts";
import { initiateBookingPaymentSandbox } from "../services/paymentSandboxService.ts";
import type { BookingStatus, DisputeCategory } from "../types.ts";
import { createDisputeSchema, paymentSandboxSchema } from "../validation/extendedSchemas.ts";
import {
  bookingStatusSchema,
  createBookingSchema,
  idParamSchema,
  paginationQuerySchema,
} from "../validation/schemas.ts";

/**
 * Creates the Express router for simulated equipment booking, dispute, and sandbox settlement endpoints.
 */
export function createBookingsRouter(): Router {
  const router = Router();

  router.use("/bookings", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get(
    "/bookings",
    requireAuth,
    validateQuery(paginationQuerySchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { page, limit } = res.locals.query as { page: number; limit: number };
      const result = listBookingsForUser({ id: user.id, role: user.role }, page, limit);
      res.json(result);
    })
  );

  router.get(
    "/bookings/:id",
    requireAuth,
    validateParams(idParamSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id: bookingId } = res.locals.params as { id: number };
      const booking = getBookingById(bookingId, { id: user.id, role: user.role });
      res.json({ booking });
    })
  );

  router.post(
    "/bookings",
    requireAuth,
    requireRole("farmer", "admin"),
    validateBody(createBookingSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const input = req.body as CreateBookingInput;
      const created = createBooking({ id: user.id, full_name: user.full_name }, input);
      res.status(201).json(created);
    })
  );

  router.patch(
    "/bookings/:id/status",
    requireAuth,
    validateParams(idParamSchema),
    validateBody(bookingStatusSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id: bookingId } = res.locals.params as { id: number };
      const { status } = req.body as { status: BookingStatus };
      const updatedStatus = updateBookingStatus(
        bookingId,
        { id: user.id, role: user.role },
        status
      );
      res.json({ ok: true, status: updatedStatus });
    })
  );

  router.get(
    "/disputes",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      res.json({ disputes: listDisputesForUser({ id: user.id, role: user.role }) });
    })
  );

  router.post(
    "/bookings/:id/disputes",
    requireAuth,
    validateParams(idParamSchema),
    validateBody(createDisputeSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id: bookingId } = res.locals.params as { id: number };
      const { category, description } = req.body as {
        category: DisputeCategory;
        description: string;
      };
      const dispute = createBookingDispute(
        bookingId,
        { id: user.id, role: user.role, full_name: user.full_name },
        { category, description }
      );
      res.status(201).json({ dispute });
    })
  );

  router.post(
    "/bookings/:id/payment-sandbox",
    requireAuth,
    validateParams(idParamSchema),
    validateBody(paymentSandboxSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id: bookingId } = res.locals.params as { id: number };
      const { method } = req.body as { method: "UPI_SANDBOX" | "CASH_ON_DELIVERY" };
      res.json(initiateBookingPaymentSandbox(bookingId, { id: user.id, role: user.role }, method));
    })
  );

  return router;
}
