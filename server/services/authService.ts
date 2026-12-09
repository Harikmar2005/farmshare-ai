import { hashPassword, signToken, verifyPassword } from "../auth.ts";
import { db } from "../db.ts";
import { AppError } from "../middleware/errorHandler.ts";
import type { UserRow } from "../types.ts";
import { recordAuditEvent } from "./auditService.ts";
import {
  clearLoginLockout,
  getActiveLockoutSeconds,
  recordFailedLoginAttempt,
} from "./authLockout.ts";
import { buildUserResponse, insertRoleProfile, type RegisterInput } from "./authProfileService.ts";

export {
  buildUserResponse,
  type ProfileUpdateInput,
  type RegisterInput,
  updateUserProfile,
} from "./authProfileService.ts";

/** Returns whether demonstration sign-in endpoints are enabled for the current environment. */
export function isDemoLoginEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_LOGIN?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/** Returns whether the demonstration administrator sign-in account is permitted. */
export function isDemoAdminEnabled(): boolean {
  return process.env.ENABLE_DEMO_ADMIN?.trim().toLowerCase() === "true";
}

/** Lists active pre-seeded demonstration user accounts respecting admin visibility rules. */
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

/** Registers a new farmer or equipment owner account and provisions its role profile atomically. */
export async function registerUser(input: RegisterInput) {
  const normalizedEmail = input.email.toLowerCase();
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail)) {
    throw new AppError(409, "An account with this email already exists.", "EMAIL_EXISTS");
  }

  const hash = await hashPassword(input.password);

  const createTx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, phone, password_hash, role, language_pref, is_demo)
         VALUES (?, ?, ?, ?, ?, 'en', 0)`
      )
      .run(input.full_name, normalizedEmail, input.phone, hash, input.role);
    const userId = Number(info.lastInsertRowid);
    insertRoleProfile(userId, input);
    return userId;
  });

  const newUserId = createTx();
  const token = signToken({
    id: newUserId,
    email: normalizedEmail,
    role: input.role,
    full_name: input.full_name,
    token_version: 1,
  });

  return { token, user: buildUserResponse(newUserId) };
}

/** Authenticates a user by email and password, enforcing 15-minute lockout after 10 failures. */
export async function loginWithPassword(
  email: string,
  password: string
): Promise<
  { token: string; user: ReturnType<typeof buildUserResponse> } | { lockedRetrySec: number }
> {
  const normalizedEmail = email.toLowerCase();
  const now = Date.now();
  const lockedRetrySec = getActiveLockoutSeconds(normalizedEmail, now);
  if (lockedRetrySec !== null) return { lockedRetrySec };

  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(normalizedEmail) as
    UserRow | undefined;

  if (!row || !(await verifyPassword(password, row.password_hash))) {
    recordFailedLoginAttempt(normalizedEmail, now);
    throw new AppError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  }
  if (!row.is_active) {
    throw new AppError(403, "Account is currently deactivated. Contact admin.", "ACCOUNT_INACTIVE");
  }

  clearLoginLockout(normalizedEmail);
  const token = signToken({
    id: row.id,
    email: row.email,
    role: row.role,
    full_name: row.full_name,
    token_version: row.token_version ?? 1,
  });
  return { token, user: buildUserResponse(row.id) };
}

/** Issues a session JWT for an enabled demonstration account. */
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

  if (!row) throw new AppError(404, "Demo account not found.", "DEMO_NOT_FOUND");
  if (row.role === "admin" && !isDemoAdminEnabled()) {
    throw new AppError(403, "Demo admin sign-in is disabled.", "DEMO_ADMIN_DISABLED");
  }
  if (!row.is_active) throw new AppError(403, "Account deactivated.", "ACCOUNT_INACTIVE");

  const token = signToken({
    id: row.id,
    email: row.email,
    role: row.role,
    full_name: row.full_name,
    token_version: row.token_version ?? 1,
  });
  return { token, user: buildUserResponse(row.id) };
}

/** Increments a user's token_version so all previously issued JWTs become invalid. */
export function revokeAllTokens(userId: number): void {
  db.prepare("UPDATE users SET token_version = token_version + 1 WHERE id = ?").run(userId);
  recordAuditEvent({
    actorUserId: userId,
    action: "AUTH_LOGOUT_ALL",
    entityType: "user",
    entityId: userId,
  });
}

/** Verifies the user's current password, saves the new async bcrypt hash, and revokes prior tokens. */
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
  recordAuditEvent({
    actorUserId: userId,
    action: "AUTH_PASSWORD_CHANGED",
    entityType: "user",
    entityId: userId,
  });
}
