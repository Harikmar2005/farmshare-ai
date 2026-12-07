import Database from "better-sqlite3";
import path from "path";

const DB_PATH = process.env.FARMSHARE_DB_PATH
  ? path.resolve(process.env.FARMSHARE_DB_PATH)
  : path.resolve(process.cwd(), "farmshare.db");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.function(
  "haversine_km",
  { deterministic: true },
  (lat1: number, lon1: number, lat2: number, lon2: number) =>
    haversineKm(Number(lat1), Number(lon1), Number(lat2), Number(lon2))
);

/**
 * Initializes all SQLite tables, indexes, and idempotent column migrations for FarmShare AI.
 */
export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('farmer', 'owner', 'admin')),
      language_pref TEXT NOT NULL DEFAULT 'en',
      is_demo INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farmer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      village TEXT NOT NULL,
      town TEXT NOT NULL,
      district TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      farm_size_acres REAL NOT NULL DEFAULT 2.5,
      primary_crops TEXT NOT NULL DEFAULT 'Paddy',
      soil_type TEXT NOT NULL DEFAULT 'Alluvial Clay',
      irrigation_source TEXT NOT NULL DEFAULT 'Canal & Borewell'
    );

    CREATE TABLE IF NOT EXISTS owner_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT NOT NULL,
      village TEXT NOT NULL,
      town TEXT NOT NULL,
      district TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
      rating_avg REAL NOT NULL DEFAULT 4.8,
      total_reviews INTEGER NOT NULL DEFAULT 0,
      years_experience INTEGER NOT NULL DEFAULT 5
    );

    CREATE TABLE IF NOT EXISTS equipment_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      tamil_name TEXT NOT NULL,
      description TEXT NOT NULL,
      icon_key TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS equipment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES equipment_categories(id),
      name TEXT NOT NULL,
      tamil_name TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      image_kind TEXT NOT NULL DEFAULT 'photo',
      price_per_hour REAL NOT NULL,
      price_per_day REAL NOT NULL,
      village TEXT NOT NULL,
      town TEXT NOT NULL,
      district TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      condition TEXT NOT NULL CHECK (condition IN ('Excellent', 'Good', 'Fair')),
      specifications_json TEXT NOT NULL,
      suitable_crops_json TEXT NOT NULL,
      suitable_activities_json TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'flagged')),
      is_demo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS equipment_availability (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      blocked_date TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT 'Owner reserved',
      UNIQUE(equipment_id, blocked_date)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_date TEXT NOT NULL,
      duration_type TEXT NOT NULL CHECK (duration_type IN ('hours', 'days')),
      duration_value INTEGER NOT NULL CHECK (duration_value > 0),
      total_price REAL NOT NULL,
      fulfillment TEXT NOT NULL DEFAULT 'Pickup' CHECK (fulfillment IN ('Pickup', 'Delivery')),
      delivery_village TEXT,
      intended_use TEXT,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Rejected', 'Completed', 'Cancelled')),
      is_simulated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
      equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'booking',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS owner_verification (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      document_ref TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      reviewed_by INTEGER REFERENCES users(id),
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_lockouts (
      email TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL,
      window_start INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_equipment_category ON equipment(category_id);
    CREATE INDEX IF NOT EXISTS idx_equipment_district ON equipment(district);
    CREATE INDEX IF NOT EXISTS idx_equipment_status_cat ON equipment(status, category_id);
    CREATE INDEX IF NOT EXISTS idx_equipment_status_dist_cat ON equipment(status, district, category_id);
    CREATE INDEX IF NOT EXISTS idx_equipment_status_geo ON equipment(status, latitude, longitude);
    CREATE INDEX IF NOT EXISTS idx_equipment_status_price ON equipment(status, price_per_hour);
    CREATE INDEX IF NOT EXISTS idx_equipment_owner ON equipment(owner_id);
    CREATE INDEX IF NOT EXISTS idx_avail_equip_date ON equipment_availability(equipment_id, blocked_date);
    CREATE INDEX IF NOT EXISTS idx_bookings_equip_date_status ON bookings(equipment_id, booking_date, status);
    CREATE INDEX IF NOT EXISTS idx_bookings_status_date ON bookings(status, booking_date);
    CREATE INDEX IF NOT EXISTS idx_bookings_farmer ON bookings(farmer_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_farmer_created ON bookings(farmer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_bookings_owner ON bookings(owner_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_owner_created ON bookings(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);
    CREATE INDEX IF NOT EXISTS idx_reviews_equipment ON reviews(equipment_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);
  `);

  const userCols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === "token_version")) {
    db.exec("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1");
  }

  const bookingCols = db.prepare("PRAGMA table_info(bookings)").all() as Array<{ name: string }>;
  if (!bookingCols.some((c) => c.name === "fulfillment")) {
    db.exec("ALTER TABLE bookings ADD COLUMN fulfillment TEXT NOT NULL DEFAULT 'Pickup'");
  }
  if (!bookingCols.some((c) => c.name === "delivery_village")) {
    db.exec("ALTER TABLE bookings ADD COLUMN delivery_village TEXT");
  }
  if (!bookingCols.some((c) => c.name === "intended_use")) {
    db.exec("ALTER TABLE bookings ADD COLUMN intended_use TEXT");
  }
}

/**
 * Runs SQLite PRAGMA optimize so query planner statistics stay current across startup and tests.
 */
export function optimizeDatabase(): void {
  db.pragma("optimize");
}

/**
 * Computes great-circle distance in kilometers between two WGS84 coordinate pairs using the Haversine formula.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  Thanjavur: { lat: 10.787, lng: 79.1378 },
  Trichy: { lat: 10.7905, lng: 78.7047 },
  Madurai: { lat: 9.9252, lng: 78.1198 },
  Coimbatore: { lat: 11.0168, lng: 76.9558 },
  Salem: { lat: 11.6643, lng: 78.146 },
  Erode: { lat: 11.341, lng: 77.7172 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
};
