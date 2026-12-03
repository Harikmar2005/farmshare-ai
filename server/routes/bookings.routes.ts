import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../auth.ts";
import { AppError, asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import {
  createBookingSchema,
  bookingStatusSchema,
  reviewSchema,
  reportSchema,
} from "../validation/schemas.ts";
import type { BookingStatus } from "../types.ts";

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  Pending: ["Accepted", "Rejected", "Cancelled"],
  Accepted: ["Completed", "Cancelled"],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

export function createBookingsRouter(): Router {
  const router = Router();

  router.get(
    "/bookings",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
      const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit || 50))));
      const offset = (page - 1) * limit;

      let where = "1=1";
      const params: unknown[] = [];

      if (user.role === "farmer") {
        where = "b.farmer_id = ?";
        params.push(user.id);
      } else if (user.role === "owner") {
        where = "b.owner_id = ?";
        params.push(user.id);
      }

      const countRow = db
        .prepare(`SELECT COUNT(*) AS total FROM bookings b WHERE ${where}`)
        .get(...params) as { total: number };

      const bookings = db
        .prepare(
          `SELECT b.*, e.name AS equipment_name, e.tamil_name AS equipment_tamil_name,
                  e.image_url, e.district, e.town,
                  f.full_name AS farmer_name, f.phone AS farmer_phone,
                  o.full_name AS owner_name,
                  COALESCE(op.business_name, o.full_name) AS owner_business,
                  (SELECT COUNT(*) FROM reviews r WHERE r.booking_id = b.id) AS has_review
           FROM bookings b
           JOIN equipment e ON e.id = b.equipment_id
           JOIN users f ON f.id = b.farmer_id
           JOIN users o ON o.id = b.owner_id
           LEFT JOIN owner_profiles op ON op.user_id = b.owner_id
           WHERE ${where}
           ORDER BY b.created_at DESC, b.id DESC
           LIMIT ? OFFSET ?`
        )
        .all(...params, limit, offset);

      res.json({
        bookings,
        pagination: {
          page,
          limit,
          total: countRow.total,
          totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
        },
      });
    })
  );

  router.get(
    "/bookings/:id",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        throw new AppError(400, "Invalid booking ID.", "INVALID_ID");
      }

      const booking = db
        .prepare(
          `SELECT b.*, e.name AS equipment_name, e.tamil_name AS equipment_tamil_name,
                  f.full_name AS farmer_name, o.full_name AS owner_name
           FROM bookings b
           JOIN equipment e ON e.id = b.equipment_id
           JOIN users f ON f.id = b.farmer_id
           JOIN users o ON o.id = b.owner_id
           WHERE b.id = ?`
        )
        .get(bookingId) as { farmer_id: number; owner_id: number } | undefined;

      if (!booking) {
        throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
      }

      const user = req.user!;
      if (
        user.role !== "admin" &&
        booking.farmer_id !== user.id &&
        booking.owner_id !== user.id
      ) {
        throw new AppError(403, "You are not authorized to view this booking.", "FORBIDDEN");
      }

      res.json({ booking });
    })
  );

  router.post(
    "/bookings",
    requireAuth,
    requireRole("farmer", "admin"),
    validateBody(createBookingSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { equipment_id, booking_date, duration_type, duration_value, notes } = req.body;

      const equip = db
        .prepare("SELECT * FROM equipment WHERE id = ? AND status = 'active'")
        .get(equipment_id) as
        | {
            id: number;
            owner_id: number;
            name: string;
            price_per_hour: number;
            price_per_day: number;
            is_available: number;
          }
        | undefined;

      if (!equip) {
        throw new AppError(404, "Equipment listing not found or inactive.", "EQUIPMENT_NOT_FOUND");
      }
      if (equip.owner_id === req.user!.id) {
        throw new AppError(400, "You cannot book your own equipment listing.", "SELF_BOOKING_NOT_ALLOWED");
      }
      if (!equip.is_available) {
        throw new AppError(409, "This equipment is currently paused by its owner.", "EQUIPMENT_PAUSED");
      }

      type BookingTxOutcome =
        | { ok: true; id: number; total_price: number }
        | { ok: false; conflict: string };

      const createBookingTx = db.transaction((): BookingTxOutcome => {
        const blocked = db
          .prepare("SELECT reason FROM equipment_availability WHERE equipment_id = ? AND blocked_date = ?")
          .get(equip.id, booking_date) as { reason: string } | undefined;
        if (blocked) {
          return { ok: false, conflict: `Date ${booking_date} is unavailable (${blocked.reason}).` };
        }

        const overlap = db
          .prepare(
            `SELECT id, status FROM bookings
             WHERE equipment_id = ? AND booking_date = ? AND status IN ('Pending', 'Accepted')`
          )
          .get(equip.id, booking_date) as { id: number; status: string } | undefined;
        if (overlap) {
          return {
            ok: false,
            conflict: `Date ${booking_date} already has an active ${overlap.status.toLowerCase()} booking for this equipment.`,
          };
        }

        const total_price =
          duration_type === "hours"
            ? Math.round(equip.price_per_hour * duration_value)
            : Math.round(equip.price_per_day * duration_value);

        const info = db
          .prepare(
            `INSERT INTO bookings (equipment_id, farmer_id, owner_id, booking_date, duration_type, duration_value, total_price, notes, status, is_simulated)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 1)`
          )
          .run(
            equip.id,
            req.user!.id,
            equip.owner_id,
            booking_date,
            duration_type,
            duration_value,
            total_price,
            notes || ""
          );

        db.prepare(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES (?, 'New Booking Request', ?, 'booking')`
        ).run(
          equip.owner_id,
          `${req.user!.full_name} requested ${equip.name} for ${booking_date} (${duration_value} ${duration_type}).`
        );

        return { ok: true, id: Number(info.lastInsertRowid), total_price };
      });

      const outcome = createBookingTx();
      if (!outcome.ok) {
        throw new AppError(409, outcome.conflict, "BOOKING_CONFLICT");
      }

      res.status(201).json({
        id: outcome.id,
        total_price: outcome.total_price,
        status: "Pending",
        is_simulated: true,
      });
    })
  );

  router.patch(
    "/bookings/:id/status",
    requireAuth,
    validateBody(bookingStatusSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        throw new AppError(400, "Invalid booking ID.", "INVALID_ID");
      }
      const { status } = req.body as { status: BookingStatus };

      const booking = db
        .prepare(
          `SELECT b.*, e.name AS equipment_name
           FROM bookings b JOIN equipment e ON e.id = b.equipment_id
           WHERE b.id = ?`
        )
        .get(bookingId) as
        | {
            id: number;
            farmer_id: number;
            owner_id: number;
            equipment_id: number;
            booking_date: string;
            status: BookingStatus;
            equipment_name: string;
          }
        | undefined;

      if (!booking) {
        throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
      }

      const user = req.user!;
      const isOwner = user.role === "owner" && booking.owner_id === user.id;
      const isFarmer = user.role === "farmer" && booking.farmer_id === user.id;
      const isAdmin = user.role === "admin";

      if (!isOwner && !isFarmer && !isAdmin) {
        throw new AppError(403, "You are not authorized to modify this booking.", "FORBIDDEN");
      }

      if (isFarmer && status !== "Cancelled") {
        throw new AppError(403, "Farmers can only cancel their own bookings.", "FORBIDDEN");
      }
      if (isOwner && !["Accepted", "Rejected", "Completed"].includes(status)) {
        throw new AppError(
          403,
          "Owners can only accept, reject, or complete bookings.",
          "FORBIDDEN"
        );
      }

      const allowedNext = VALID_TRANSITIONS[booking.status] || [];
      if (!allowedNext.includes(status)) {
        throw new AppError(
          409,
          `Cannot transition booking from ${booking.status} to ${status}.`,
          "INVALID_STATUS_TRANSITION"
        );
      }

      db.prepare("UPDATE bookings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
        status,
        bookingId
      );

      const targetNotifUser = isFarmer ? booking.owner_id : booking.farmer_id;
      db.prepare(
        `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'booking')`
      ).run(
        targetNotifUser,
        `Booking ${status}`,
        `${booking.equipment_name} booking for ${booking.booking_date} is now ${status}.`
      );

      res.json({ ok: true, status });
    })
  );

  router.post(
    "/reviews",
    requireAuth,
    requireRole("farmer"),
    validateBody(reviewSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { booking_id, rating, comment } = req.body;

      const booking = db
        .prepare("SELECT * FROM bookings WHERE id = ?")
        .get(booking_id) as
        | { id: number; farmer_id: number; equipment_id: number; owner_id: number; status: string }
        | undefined;

      if (!booking) {
        throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
      }
      if (booking.farmer_id !== req.user!.id) {
        throw new AppError(403, "You can only review your own bookings.", "FORBIDDEN");
      }
      if (!["Completed", "Accepted"].includes(booking.status)) {
        throw new AppError(
          400,
          "You can only review accepted or completed bookings.",
          "INVALID_REVIEW_STATE"
        );
      }

      const existing = db.prepare("SELECT id FROM reviews WHERE booking_id = ?").get(booking.id);
      if (existing) {
        throw new AppError(409, "Review already submitted for this booking.", "REVIEW_EXISTS");
      }

      db.prepare(
        `INSERT INTO reviews (booking_id, equipment_id, farmer_id, owner_id, rating, comment)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(booking.id, booking.equipment_id, req.user!.id, booking.owner_id, rating, comment);

      const agg = db
        .prepare(
          `SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS cnt
           FROM reviews WHERE owner_id = ?`
        )
        .get(booking.owner_id) as { avg_rating: number; cnt: number };

      db.prepare("UPDATE owner_profiles SET rating_avg = ?, total_reviews = ? WHERE user_id = ?").run(
        agg.avg_rating || 4.8,
        agg.cnt,
        booking.owner_id
      );

      res.status(201).json({ ok: true });
    })
  );

  router.post(
    "/reports",
    requireAuth,
    validateBody(reportSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { equipment_id, reason, details } = req.body;
      const equipExists = db.prepare("SELECT id FROM equipment WHERE id = ?").get(equipment_id);
      if (!equipExists) {
        throw new AppError(404, "Equipment listing not found.", "EQUIPMENT_NOT_FOUND");
      }

      db.prepare(
        `INSERT INTO reports (equipment_id, reporter_user_id, reason, details, status)
         VALUES (?, ?, ?, ?, 'open')`
      ).run(equipment_id, req.user!.id, reason, details || "");

      res.status(201).json({ ok: true });
    })
  );

  return router;
}
