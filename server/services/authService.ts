import { db, DISTRICT_COORDS } from "../db.ts";
import { hashPassword, verifyPassword, signToken } from "../auth.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { UserRow } from "../types.ts";

const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MAX_FAILURES = 10;

export interface RegisterInput {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  role: "farmer" | "owner";
  district: string;
  town?: string;
  village?: string;
  farm_size_acres?: number;
  primary_crops?: string;
  business_name?: string;
}

export interface ProfileUpdateInput {
  full_name?: string;
  phone?: string;
  district?: string;
  town?: string;
  village?: string;
  farm_size_acres?: number;
  primary_crops?: string;
  business_name?: string;
}

/**
 * Returns whether demonstration sign-in endpoints are enabled for the current environment.
 */
export function isDemoLoginEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_LOGIN?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/**
 * Returns whether the demonstration administrator sign-in account is permitted.
 */
export function isDemoAdminEnabled(): boolean {
  return process.env.ENABLE_DEMO_ADMIN?.trim().toLowerCase() === "true";
}

/**
 * Loads a sanitized user object and role-specific profile without sensitive hash fields.
 */
export function buildUserResponse(userId: number) {
  const user = db
    .prepare(
      `SELECT id, full_name, email, phone, role, language_pref, is_demo, is_active, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as Omit<UserRow, "password_hash"> | undefined;

  if (!user) return null;

  let profile: Record<string, unknown> | null = null;
  if (user.role === "farmer") {
    profile =
      (db.prepare("SELECT * FROM farmer_profiles WHERE user_id = ?").get(userId) as
        Record<string, unknown> | undefined) || null;
  } else if (user.role === "owner") {
    profile =
      (db.prepare("SELECT * FROM owner_profiles WHERE user_id = ?").get(userId) as
        Record<string, unknown> | undefined) || null;
  }

  return { ...user, profile };
}

/**
 * Lists active pre-seeded demonstration user accounts respecting admin visibility rules.
 */
export function listDemoAccounts() {
  if (!isDemoLoginEnabled()) {
    throw new AppError(404, "Demo accounts are disabled.", "DEMO_DISABLED");
  }
  const allowAdmin = isDemoAdminEnabled();
  return db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.role, u.is_demo,
              fp.district AS farmer_district, fp.primary_crops, fp.farm_size_acres,
              op.business_name, op.district AS owner_district, op.verification_status
       FROM users u
       LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
       LEFT JOIN owner_profiles op ON op.user_id = u.id
       WHERE u.is_demo = 1 AND u.is_active = 1 ${allowAdmin ? "" : "AND u.role != 'admin'"}
       ORDER BY u.role, u.id`
    )
    .all();
}

/**
 * Registers a new farmer or equipment owner account and provisions its role profile atomically.
 */
export async function registerUser(input: RegisterInput) {
  const normalizedEmail = input.email.toLowerCase();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
  if (existing) {
    throw new AppError(409, "An account with this email already exists.", "EMAIL_EXISTS");
  }

  const coords = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const hash = await hashPassword(input.password);

  const createTx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, phone, password_hash, role, language_pref, is_demo)
         VALUES (?, ?, ?, ?, ?, 'en', 0)`
      )
      .run(input.full_name, normalizedEmail, input.phone, hash, input.role);
    const userId = Number(info.lastInsertRowid);

    if (input.role === "farmer") {
      db.prepare(
        `INSERT INTO farmer_profiles (user_id, village, town, district, latitude, longitude, farm_size_acres, primary_crops)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        input.village || input.district,
        input.town || input.district,
        input.district,
        coords.lat,
        coords.lng,
        input.farm_size_acres ?? 2.5,
        input.primary_crops || "Paddy"
      );
    } else {
      const biz = input.business_name || `${input.full_name} Agro Rentals`;
      db.prepare(
        `INSERT INTO owner_profiles (user_id, business_name, village, town, district, latitude, longitude, verification_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
      ).run(
        userId,
        biz,
        input.village || input.district,
        input.town || input.district,
        input.district,
        coords.lat,
        coords.lng
      );
      db.prepare(
        `INSERT INTO owner_verification (owner_user_id, document_ref, notes, status)
         VALUES (?, ?, 'Pending admin verification', 'pending')`
      ).run(userId, `REG-${userId}-${Date.now().toString().slice(-4)}`);
    }
    return userId;
  });

  const newUserId = createTx();
  const userObj = buildUserResponse(newUserId);
  const token = signToken({
    id: newUserId,
    email: normalizedEmail,
    role: input.role,
    full_name: input.full_name,
    token_version: 1,
  });

  return { token, user: userObj };
}

/**
 * Authenticates a user by email and password, enforcing 15-minute lockout after 10 failures.
 */
export async function loginWithPassword(
  email: string,
  password: string
): Promise<
  { token: string; user: ReturnType<typeof buildUserResponse> } | { lockedRetrySec: number }
> {
  const normalizedEmail = email.toLowerCase();
  const now = Date.now();

  const lockRow = db
    .prepare("SELECT failed_count, window_start, locked_until FROM login_lockouts WHERE email = ?")
    .get(normalizedEmail) as
    { failed_count: number; window_start: number; locked_until: number } | undefined;

  if (lockRow && lockRow.locked_until > now) {
    return { lockedRetrySec: Math.max(1, Math.ceil((lockRow.locked_until - now) / 1000)) };
  }

  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(normalizedEmail) as
    UserRow | undefined;

  if (!row || !(await verifyPassword(password, row.password_hash))) {
    const recordFailure = db.transaction(() => {
      const current = db
        .prepare(
          "SELECT failed_count, window_start, locked_until FROM login_lockouts WHERE email = ?"
        )
        .get(normalizedEmail) as
        { failed_count: number; window_start: number; locked_until: number } | undefined;

      if (
        !current ||
        now - current.window_start > LOCKOUT_WINDOW_MS ||
        (current.locked_until > 0 && current.locked_until <= now)
      ) {
        db.prepare(
          `INSERT OR REPLACE INTO login_lockouts (email, failed_count, window_start, locked_until)
           VALUES (?, 1, ?, 0)`
        ).run(normalizedEmail, now);
        return;
      }

      const nextCount = current.failed_count + 1;
      const lockedUntil = nextCount >= LOCKOUT_MAX_FAILURES ? now + LOCKOUT_WINDOW_MS : 0;
      db.prepare(
        "UPDATE login_lockouts SET failed_count = ?, locked_until = ? WHERE email = ?"
      ).run(nextCount, lockedUntil, normalizedEmail);
    });
    recordFailure();
    throw new AppError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  }

  if (!row.is_active) {
    throw new AppError(403, "Account is currently deactivated. Contact admin.", "ACCOUNT_INACTIVE");
  }

  db.prepare("DELETE FROM login_lockouts WHERE email = ?").run(normalizedEmail);

  const token = signToken({
    id: row.id,
    email: row.email,
    role: row.role,
    full_name: row.full_name,
    token_version: row.token_version ?? 1,
  });
  return { token, user: buildUserResponse(row.id) };
}

/**
 * Issues a session JWT for an enabled demonstration account.
 */
export function loginDemoAccount(userId: number) {
  if (!isDemoLoginEnabled()) {
    throw new AppError(404, "Demo login is disabled.", "DEMO_DISABLED");
  }

  const row = db
    .prepare(
      "SELECT id, email, role, full_name, is_demo, is_active, token_version FROM users WHERE id = ? AND is_demo = 1"
    )
    .get(userId) as
    | Pick<
        UserRow,
        "id" | "email" | "role" | "full_name" | "is_demo" | "is_active" | "token_version"
      >
    | undefined;

  if (!row) {
    throw new AppError(404, "Demo account not found.", "DEMO_NOT_FOUND");
  }
  if (row.role === "admin" && !isDemoAdminEnabled()) {
    throw new AppError(403, "Demo admin sign-in is disabled.", "DEMO_ADMIN_DISABLED");
  }
  if (!row.is_active) {
    throw new AppError(403, "Account deactivated.", "ACCOUNT_INACTIVE");
  }

  const token = signToken({
    id: row.id,
    email: row.email,
    role: row.role,
    full_name: row.full_name,
    token_version: row.token_version ?? 1,
  });
  return { token, user: buildUserResponse(row.id) };
}

/**
 * Increments a user's token_version so all previously issued JWTs become invalid.
 */
export function revokeAllTokens(userId: number): void {
  db.prepare("UPDATE users SET token_version = token_version + 1 WHERE id = ?").run(userId);
}

/**
 * Verifies the user's current password, saves the new async bcrypt hash, and revokes prior tokens.
 */
export async function changeUserPassword(
  userId: number,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(userId) as
    { password_hash: string } | undefined;

  if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
    throw new AppError(401, "Current password is incorrect.", "INVALID_CURRENT_PASSWORD");
  }

  const newHash = await hashPassword(newPassword);
  db.prepare(
    "UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?"
  ).run(newHash, userId);
}

/**
 * Updates user contact info and role-specific location or farm details.
 */
export function updateUserProfile(
  userId: number,
  role: "farmer" | "owner" | "admin",
  input: ProfileUpdateInput
) {
  if (input.full_name || input.phone) {
    db.prepare(
      "UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?"
    ).run(input.full_name ?? null, input.phone ?? null, userId);
  }

  const coords = input.district ? DISTRICT_COORDS[input.district] : undefined;

  if (role === "farmer") {
    db.prepare(
      `UPDATE farmer_profiles
       SET village = COALESCE(?, village),
           town = COALESCE(?, town),
           district = COALESCE(?, district),
           latitude = COALESCE(?, latitude),
           longitude = COALESCE(?, longitude),
           farm_size_acres = COALESCE(?, farm_size_acres),
           primary_crops = COALESCE(?, primary_crops)
       WHERE user_id = ?`
    ).run(
      input.village ?? null,
      input.town ?? null,
      input.district ?? null,
      coords?.lat ?? null,
      coords?.lng ?? null,
      input.farm_size_acres ?? null,
      input.primary_crops ?? null,
      userId
    );
  } else if (role === "owner") {
    db.prepare(
      `UPDATE owner_profiles
       SET business_name = COALESCE(?, business_name),
           village = COALESCE(?, village),
           town = COALESCE(?, town),
           district = COALESCE(?, district),
           latitude = COALESCE(?, latitude),
           longitude = COALESCE(?, longitude)
       WHERE user_id = ?`
    ).run(
      input.business_name ?? null,
      input.village ?? null,
      input.town ?? null,
      input.district ?? null,
      coords?.lat ?? null,
      coords?.lng ?? null,
      userId
    );
  }

  return buildUserResponse(userId);
}
