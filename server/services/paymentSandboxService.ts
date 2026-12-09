import crypto from "crypto";

import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import { recordAuditEvent } from "./auditService.ts";

/** Returns whether simulated online payment sandbox routes are enabled via environment config. */
export function isPaymentSandboxEnabled(): boolean {
  return process.env.ENABLE_PAYMENT_SANDBOX?.trim().toLowerCase() === "true";
}

/**
 * Initiates a strictly simulated payment sandbox reference for a booking when enabled; never handles card data.
 */
export function initiateBookingPaymentSandbox(
  bookingId: number,
  actor: { id: number; role: "farmer" | "owner" | "admin" },
  method: "UPI_SANDBOX" | "CASH_ON_DELIVERY"
) {
  if (!isPaymentSandboxEnabled()) {
    throw new AppError(
      403,
      "Payment gateway settlement is disabled in this environment. Set ENABLE_PAYMENT_SANDBOX=true only for non-production sandbox testing.",
      "PAYMENT_SANDBOX_DISABLED"
    );
  }

  const booking = db
    .prepare("SELECT id, farmer_id, total_price, status FROM bookings WHERE id = ?")
    .get(bookingId) as
    { id: number; farmer_id: number; total_price: number; status: string } | undefined;

  if (!booking) {
    throw new AppError(404, "Booking not found.", "BOOKING_NOT_FOUND");
  }
  if (actor.role !== "admin" && booking.farmer_id !== actor.id) {
    throw new AppError(
      403,
      "Only the booking farmer may initiate sandbox settlement.",
      "FORBIDDEN"
    );
  }
  if (booking.status === "Cancelled" || booking.status === "Rejected") {
    throw new AppError(
      409,
      "Cannot settle a cancelled or rejected booking.",
      "INVALID_BOOKING_STATE"
    );
  }

  const ref = `SANDBOX-${method === "UPI_SANDBOX" ? "UPI" : "COD"}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const sandboxStatus = method === "UPI_SANDBOX" ? "sandbox_authorized" : "cash_pending";

  db.prepare(
    `UPDATE bookings
     SET payment_sandbox_status = ?, payment_sandbox_ref = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(sandboxStatus, ref, bookingId);

  recordAuditEvent({
    actorUserId: actor.id,
    action: "PAYMENT_SANDBOX_RECORDED",
    entityType: "booking",
    entityId: bookingId,
    details: { method, sandboxStatus, ref },
  });

  return {
    ok: true,
    is_simulated: true,
    payment_sandbox_status: sandboxStatus,
    payment_sandbox_ref: ref,
    amount_inr: booking.total_price,
    disclaimer:
      "Simulated sandbox transaction only — no real money or payment instruments processed.",
  };
}
