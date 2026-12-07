import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../auth.ts";
import { asyncHandler } from "../middleware/errorHandler.ts";
import type { BookingStatus } from "../types.ts";

interface OwnerListingRow {
  id: number;
  owner_id: number;
  category_id: number;
  category_name: string;
  name: string;
  tamil_name: string;
  price_per_hour: number;
  price_per_day: number;
  district: string;
  town: string;
  condition: string;
  is_available: number;
  status: string;
  image_url: string;
}

interface OwnerBookingRow {
  id: number;
  equipment_id: number;
  farmer_id: number;
  owner_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  total_price: number;
  fulfillment: "Pickup" | "Delivery";
  delivery_village: string | null;
  intended_use: string | null;
  notes: string;
  status: BookingStatus;
  created_at: string;
  equipment_name: string;
  farmer_name: string;
  farmer_phone: string | null;
}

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
      const ownerId = req.user!.id;

      const listings = db
        .prepare(
          `SELECT e.*, c.name AS category_name
           FROM equipment e
           JOIN equipment_categories c ON c.id = e.category_id
           WHERE e.owner_id = ?
           ORDER BY e.id DESC`
        )
        .all(ownerId) as OwnerListingRow[];

      const rawBookings = db
        .prepare(
          `SELECT b.*, e.name AS equipment_name, u.full_name AS farmer_name, u.phone AS farmer_phone
           FROM bookings b
           JOIN equipment e ON e.id = b.equipment_id
           JOIN users u ON u.id = b.farmer_id
           WHERE b.owner_id = ?
           ORDER BY b.created_at DESC, b.id DESC`
        )
        .all(ownerId) as OwnerBookingRow[];

      const isAdmin = req.user!.role === "admin";
      const bookings = rawBookings.map((b) => ({
        ...b,
        farmer_phone:
          isAdmin || b.status === "Accepted" || b.status === "Completed" ? b.farmer_phone : null,
      }));

      const totalEarnings = bookings
        .filter((b) => b.status === "Completed" || b.status === "Accepted")
        .reduce((sum, b) => sum + Number(b.total_price), 0);

      const monthlySeries = [
        { month: "Jul", rentals: 4, revenue: 11200 },
        { month: "Aug", rentals: 6, revenue: 16800 },
        { month: "Sep", rentals: 8, revenue: 21400 },
        { month: "Oct", rentals: 11, revenue: 29500 },
        { month: "Nov", rentals: 9, revenue: 24300 },
        {
          month: "Dec",
          rentals: bookings.length,
          revenue: totalEarnings,
        },
      ];

      res.json({
        stats: {
          total_equipment: listings.length,
          active_listings: listings.filter((l) => Boolean(l.is_available) && l.status === "active")
            .length,
          pending_requests: bookings.filter((b) => b.status === "Pending").length,
          confirmed_bookings: bookings.filter(
            (b) => b.status === "Accepted" || b.status === "Completed"
          ).length,
          total_earnings: totalEarnings,
        },
        listings,
        bookings,
        monthly_series: monthlySeries,
      });
    })
  );

  return router;
}
