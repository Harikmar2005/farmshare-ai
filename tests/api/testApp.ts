import { initSchema, db } from "../../server/db.ts";
import { seedDatabase } from "../../server/seed.ts";
import { createApp } from "../../server/app.ts";

let initialized = false;

export function getTestApp() {
  if (!initialized) {
    initSchema();
    seedDatabase();
    initialized = true;
  }
  return createApp();
}

export function getDemoUserId(role: "farmer" | "owner" | "admin", offset = 0): number {
  const rows = db
    .prepare("SELECT id FROM users WHERE is_demo = 1 AND role = ? ORDER BY id ASC")
    .all(role) as Array<{ id: number }>;
  const target = rows[offset];
  if (!target) {
    throw new Error(`No demo user found for role ${role} at offset ${offset}`);
  }
  return target.id;
}

export { db };
