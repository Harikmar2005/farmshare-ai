import { db } from "../../db.ts";
import { AppError } from "../../middleware/errorHandler.ts";

export interface EquipmentAlternativeItem {
  id: number;
  name: string;
  tamil_name: string;
  category_id: number;
  category_name: string;
  district: string;
  town: string;
  village: string;
  price_per_hour: number;
  price_per_day: number;
  condition: string;
  distance_km: number;
  next_available_date: string;
  image_url: string;
  business_name: string;
  rating_avg: number;
}

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function findNextAvailableDate(equipmentId: number, fromDateStr: string): string {
  const todayStr = new Date().toISOString().slice(0, 10);
  const startStr = fromDateStr >= todayStr ? fromDateStr : todayStr;

  const blocked = db
    .prepare(
      "SELECT blocked_date FROM equipment_availability WHERE equipment_id = ? AND blocked_date >= ?"
    )
    .all(equipmentId, startStr) as Array<{ blocked_date: string }>;
  const booked = db
    .prepare(
      `SELECT booking_date FROM bookings
       WHERE equipment_id = ? AND booking_date >= ? AND status IN ('Pending', 'Accepted')`
    )
    .all(equipmentId, startStr) as Array<{ booking_date: string }>;

  const busy = new Set<string>([
    ...blocked.map((b) => b.blocked_date),
    ...booked.map((b) => b.booking_date),
  ]);

  for (let offset = 0; offset < 60; offset += 1) {
    const candidate = addDaysIso(startStr, offset);
    if (!busy.has(candidate)) {
      return candidate;
    }
  }
  return startStr;
}

/**
 * Finds up to 4 active, free equipment listings in the same category sorted by distance from the requested listing.
 */
export function getNearbyEquipmentAlternatives(
  equipmentId: number,
  dateStr?: string
): { equipment_id: number; date: string; alternatives: EquipmentAlternativeItem[] } {
  const targetDate = dateStr || new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const source = db
    .prepare("SELECT id, category_id, latitude, longitude FROM equipment WHERE id = ?")
    .get(equipmentId) as
    { id: number; category_id: number; latitude: number; longitude: number } | undefined;

  if (!source) {
    throw new AppError(404, "Equipment not found.", "EQUIPMENT_NOT_FOUND");
  }

  const rows = db
    .prepare(
      `SELECT e.id, e.name, e.tamil_name, e.category_id, c.name AS category_name,
              e.district, e.town, e.village, e.price_per_hour, e.price_per_day,
              e.condition, e.image_url,
              COALESCE(op.business_name, u.full_name) AS business_name,
              COALESCE(op.rating_avg, 4.7) AS rating_avg,
              haversine_km(?, ?, e.latitude, e.longitude) AS distance_km
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       JOIN users u ON u.id = e.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = e.owner_id
       WHERE e.status = 'active'
         AND u.is_active = 1
         AND e.is_available = 1
         AND e.category_id = ?
         AND e.id != ?
         AND NOT EXISTS (
           SELECT 1 FROM equipment_availability ea
           WHERE ea.equipment_id = e.id AND ea.blocked_date = ?
         )
         AND NOT EXISTS (
           SELECT 1 FROM bookings b
           WHERE b.equipment_id = e.id AND b.booking_date = ? AND b.status IN ('Pending', 'Accepted')
         )
         AND NOT EXISTS (
           SELECT 1 FROM group_bookings gb
           WHERE gb.equipment_id = e.id AND gb.booking_date = ? AND gb.status IN ('Ready', 'Confirmed')
         )
       ORDER BY distance_km ASC, e.id ASC
       LIMIT 4`
    )
    .all(
      source.latitude,
      source.longitude,
      source.category_id,
      source.id,
      targetDate,
      targetDate,
      targetDate
    ) as Array<Omit<EquipmentAlternativeItem, "next_available_date">>;

  const alternatives: EquipmentAlternativeItem[] = rows.map((row) => ({
    ...row,
    distance_km: Number(row.distance_km),
    next_available_date: findNextAvailableDate(row.id, targetDate),
  }));

  return {
    equipment_id: source.id,
    date: targetDate,
    alternatives,
  };
}
