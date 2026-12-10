import { db } from "../db.ts";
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

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function buildMonthlySeries(
  bookings: OwnerBookingRow[],
  referenceDate = new Date()
): Array<{ month: string; rentals: number; revenue: number }> {
  const buckets: Array<{ month: string; rentals: number; revenue: number }> = [];
  const bucketMap = new Map<string, { month: string; rentals: number; revenue: number }>();
  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth();

  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(refYear, refMonth - offset, 1));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const entry = { month: MONTH_LABELS[dt.getUTCMonth()], rentals: 0, revenue: 0 };
    buckets.push(entry);
    bucketMap.set(key, entry);
  }

  for (const booking of bookings) {
    if (booking.status !== "Accepted" && booking.status !== "Completed") continue;
    const bookingMonth = booking.booking_date.slice(0, 7);
    const createdMonth = booking.created_at.slice(0, 7);
    const targetBucket = bucketMap.get(bookingMonth) ?? bucketMap.get(createdMonth);
    if (!targetBucket) continue;
    targetBucket.rentals += 1;
    targetBucket.revenue += Number(booking.total_price) || 0;
  }

  return buckets;
}

/**
 * Loads owner fleet listings, privacy-filtered bookings, earnings KPIs, and monthly trends.
 */
export function getOwnerOverview(ownerId: number, actorRole: string) {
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

  const isAdmin = actorRole === "admin";
  const bookings = rawBookings.map((b) => ({
    ...b,
    farmer_phone:
      isAdmin || b.status === "Accepted" || b.status === "Completed" ? b.farmer_phone : null,
  }));

  const totalEarnings = bookings
    .filter((b) => b.status === "Completed" || b.status === "Accepted")
    .reduce((sum, b) => sum + Number(b.total_price), 0);

  const monthlySeries = buildMonthlySeries(bookings);

  return {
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
  };
}
