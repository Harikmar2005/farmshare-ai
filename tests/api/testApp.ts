import { beforeAll } from "vitest";

import { createApp } from "../../server/app.ts";
import { signToken } from "../../server/auth.ts";
import { db, initSchema } from "../../server/db.ts";
import { seedDatabase } from "../../server/seed.ts";

let seedPromise: Promise<void> | null = null;

export async function ensureTestSeeded(): Promise<void> {
  initSchema();
  if (!seedPromise) {
    seedPromise = seedDatabase();
  }
  await seedPromise;
}

export function getTestApp() {
  initSchema();
  beforeAll(async () => {
    await ensureTestSeeded();
  });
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

export function getDemoUserToken(role: "farmer" | "owner" | "admin", offset = 0): string {
  const rows = db
    .prepare(
      "SELECT id, email, role, full_name, token_version FROM users WHERE is_demo = 1 AND role = ? ORDER BY id ASC"
    )
    .all(role) as Array<{
    id: number;
    email: string;
    role: "farmer" | "owner" | "admin";
    full_name: string;
    token_version: number;
  }>;
  const target = rows[offset];
  if (!target) {
    throw new Error(`No demo user found for role ${role} at offset ${offset}`);
  }
  return signToken(target);
}

export function bodyAs<T = Record<string, unknown>>(res: { body: unknown }): T {
  return res.body as T;
}

export { db };
