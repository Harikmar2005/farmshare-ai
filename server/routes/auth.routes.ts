import { Router } from "express";
import { db, DISTRICT_COORDS } from "../db.ts";
import { hashPassword, verifyPassword, signToken, requireAuth, type AuthenticatedRequest } from "../auth.ts";
import { AppError, asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import { createRateLimiter } from "../middleware/security.ts";
import {
  registerSchema,
  loginSchema,
  demoLoginSchema,
  updateProfileSchema,
} from "../validation/schemas.ts";
import type { UserRow } from "../types.ts";

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 25,
  keyPrefix: "auth",
});

const loginRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 5,
  keyPrefix: "auth-login",
  keyGenerator: (req) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    return `${ip}:${email}`;
  },
});

export function isDemoLoginEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_LOGIN?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function isDemoAdminEnabled(): boolean {
  return process.env.ENABLE_DEMO_ADMIN?.trim().toLowerCase() === "true";
}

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
        | Record<string, unknown>
        | undefined) || null;
  } else if (user.role === "owner") {
    profile =
      (db.prepare("SELECT * FROM owner_profiles WHERE user_id = ?").get(userId) as
        | Record<string, unknown>
        | undefined) || null;
  }

  return { ...user, profile };
}

export function createAuthRouter(): Router {
  const router = Router();

  router.get(
    "/demo-accounts",
    asyncHandler((_req, res) => {
      if (!isDemoLoginEnabled()) {
        throw new AppError(404, "Demo accounts are disabled.", "DEMO_DISABLED");
      }
      const allowAdmin = isDemoAdminEnabled();
      const accounts = db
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
      res.json({ accounts });
    })
  );

  router.post(
    "/register",
    authRateLimiter,
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const {
        full_name,
        email,
        phone,
        password,
        role,
        district,
        town,
        village,
        farm_size_acres,
        primary_crops,
        business_name,
      } = req.body;

      const normalizedEmail = email.toLowerCase();
      const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
      if (existing) {
        throw new AppError(409, "An account with this email already exists.", "EMAIL_EXISTS");
      }

      const coords = DISTRICT_COORDS[district] || DISTRICT_COORDS.Thanjavur;
      const hash = await hashPassword(password);

      const createTx = db.transaction(() => {
        const info = db
          .prepare(
            `INSERT INTO users (full_name, email, phone, password_hash, role, language_pref, is_demo)
             VALUES (?, ?, ?, ?, ?, 'en', 0)`
          )
          .run(full_name, normalizedEmail, phone, hash, role);
        const userId = Number(info.lastInsertRowid);

        if (role === "farmer") {
          db.prepare(
            `INSERT INTO farmer_profiles (user_id, village, town, district, latitude, longitude, farm_size_acres, primary_crops)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            userId,
            village || district,
            town || district,
            district,
            coords.lat,
            coords.lng,
            farm_size_acres ?? 2.5,
            primary_crops || "Paddy"
          );
        } else {
          const biz = business_name || `${full_name} Agro Rentals`;
          db.prepare(
            `INSERT INTO owner_profiles (user_id, business_name, village, town, district, latitude, longitude, verification_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
          ).run(
            userId,
            biz,
            village || district,
            town || district,
            district,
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
        role,
        full_name,
      });

      res.status(201).json({ token, user: userObj });
    })
  );

  router.post(
    "/login",
    loginRateLimiter,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.body;
      const normalizedEmail = email.toLowerCase();

      const row = db
        .prepare("SELECT * FROM users WHERE email = ?")
        .get(normalizedEmail) as UserRow | undefined;

      if (!row || !(await verifyPassword(password, row.password_hash))) {
        throw new AppError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
      }
      if (!row.is_active) {
        throw new AppError(403, "Account is currently deactivated. Contact admin.", "ACCOUNT_INACTIVE");
      }

      const token = signToken({
        id: row.id,
        email: row.email,
        role: row.role,
        full_name: row.full_name,
      });
      res.json({ token, user: buildUserResponse(row.id) });
    })
  );

  router.post(
    "/demo-login",
    authRateLimiter,
    validateBody(demoLoginSchema),
    asyncHandler((req, res) => {
      if (!isDemoLoginEnabled()) {
        throw new AppError(404, "Demo login is disabled.", "DEMO_DISABLED");
      }

      const { userId } = req.body;
      const row = db
        .prepare(
          "SELECT id, email, role, full_name, is_demo, is_active FROM users WHERE id = ? AND is_demo = 1"
        )
        .get(userId) as Pick<UserRow, "id" | "email" | "role" | "full_name" | "is_demo" | "is_active"> | undefined;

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
      });
      res.json({ token, user: buildUserResponse(row.id) });
    })
  );

  router.get(
    "/me",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const userObj = buildUserResponse(req.user!.id);
      if (!userObj) {
        throw new AppError(404, "User not found.", "USER_NOT_FOUND");
      }
      res.json({ user: userObj });
    })
  );

  router.put(
    "/profile",
    requireAuth,
    validateBody(updateProfileSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const userId = req.user!.id;
      const role = req.user!.role;
      const {
        full_name,
        phone,
        district,
        town,
        village,
        farm_size_acres,
        primary_crops,
        business_name,
      } = req.body;

      if (full_name || phone) {
        db.prepare(
          "UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?"
        ).run(full_name ?? null, phone ?? null, userId);
      }

      const coords = district ? DISTRICT_COORDS[district] : undefined;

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
          village ?? null,
          town ?? null,
          district ?? null,
          coords?.lat ?? null,
          coords?.lng ?? null,
          farm_size_acres ?? null,
          primary_crops ?? null,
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
          business_name ?? null,
          village ?? null,
          town ?? null,
          district ?? null,
          coords?.lat ?? null,
          coords?.lng ?? null,
          userId
        );
      }

      res.json({ user: buildUserResponse(userId) });
    })
  );

  return router;
}
