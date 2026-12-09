import type Database from "better-sqlite3";

interface SchemaMigration {
  id: string;
  description: string;
  up: (db: Database.Database) => void;
}

function addColumnIfMissing(
  db: Database.Database,
  table: string,
  column: string,
  definitionSql: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definitionSql}`);
  }
}

const MIGRATIONS: SchemaMigration[] = [
  {
    id: "001_user_token_version_and_booking_fulfillment",
    description: "Ensure users.token_version and booking fulfillment/intended_use columns exist",
    up: (db) => {
      addColumnIfMissing(db, "users", "token_version", "INTEGER NOT NULL DEFAULT 1");
      addColumnIfMissing(db, "bookings", "fulfillment", "TEXT NOT NULL DEFAULT 'Pickup'");
      addColumnIfMissing(db, "bookings", "delivery_village", "TEXT");
      addColumnIfMissing(db, "bookings", "intended_use", "TEXT");
    },
  },
  {
    id: "002_cost_breakdown_and_payment_sandbox",
    description: "Add optional cost breakdown and simulated payment sandbox state on bookings",
    up: (db) => {
      addColumnIfMissing(db, "bookings", "cost_breakdown_json", "TEXT");
      addColumnIfMissing(db, "bookings", "payment_sandbox_status", "TEXT NOT NULL DEFAULT 'none'");
      addColumnIfMissing(db, "bookings", "payment_sandbox_ref", "TEXT");
    },
  },
  {
    id: "003_equipment_doc_verification",
    description: "Add equipment document verification reference and verification status columns",
    up: (db) => {
      addColumnIfMissing(db, "equipment", "doc_reference", "TEXT NOT NULL DEFAULT ''");
      addColumnIfMissing(
        db,
        "equipment",
        "doc_verification_status",
        "TEXT NOT NULL DEFAULT 'unverified'"
      );
    },
  },
  {
    id: "004_group_bookings_disputes_audit",
    description: "Create community group booking, booking dispute, and security audit tables",
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS group_bookings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
          organizer_farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          booking_date TEXT NOT NULL,
          duration_type TEXT NOT NULL CHECK (duration_type IN ('hours', 'days')),
          duration_value INTEGER NOT NULL CHECK (duration_value > 0),
          estimated_total REAL NOT NULL,
          cost_breakdown_json TEXT,
          fulfillment TEXT NOT NULL DEFAULT 'Pickup' CHECK (fulfillment IN ('Pickup', 'Delivery')),
          delivery_village TEXT,
          intended_use TEXT,
          min_participants INTEGER NOT NULL DEFAULT 2 CHECK (min_participants BETWEEN 2 AND 10),
          notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Ready', 'Confirmed', 'Cancelled', 'Expired')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS group_booking_participants (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          group_booking_id INTEGER NOT NULL REFERENCES group_bookings(id) ON DELETE CASCADE,
          farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          allocated_share_inr REAL NOT NULL,
          contribution_inr REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'Invited' CHECK (status IN ('Invited', 'Accepted', 'Declined', 'Cancelled')),
          responded_at TEXT,
          UNIQUE(group_booking_id, farmer_id)
        );

        CREATE TABLE IF NOT EXISTS booking_disputes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
          reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          category TEXT NOT NULL,
          description TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
          resolution_note TEXT NOT NULL DEFAULT '',
          resolved_by INTEGER REFERENCES users(id),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id INTEGER,
          details_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_group_bookings_equip_date ON group_bookings(equipment_id, booking_date, status);
        CREATE INDEX IF NOT EXISTS idx_group_bookings_org ON group_bookings(organizer_farmer_id);
        CREATE INDEX IF NOT EXISTS idx_group_participants_farmer ON group_booking_participants(farmer_id, status);
        CREATE INDEX IF NOT EXISTS idx_disputes_booking ON booking_disputes(booking_id);
        CREATE INDEX IF NOT EXISTS idx_disputes_status ON booking_disputes(status);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC, id DESC);
      `);
    },
  },
];

/** Applies tracked idempotent SQLite schema migrations atomically. */
export function runSchemaMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = db.prepare("SELECT id FROM schema_migrations").all() as Array<{ id: string }>;
  const applied = new Set(appliedRows.map((r) => r.id));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    const applyTx = db.transaction(() => {
      migration.up(db);
      db.prepare("INSERT INTO schema_migrations (id, description) VALUES (?, ?)").run(
        migration.id,
        migration.description
      );
    });
    applyTx();
  }
}
