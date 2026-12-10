import bcrypt from "bcryptjs";
import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

import { USER_ROLES } from "../shared/constants.ts";
import { db } from "./db.ts";
import { AppError } from "./middleware/errorHandler.ts";

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString("hex");

/**
 * Resolves the HMAC JWT signing secret, throwing in production if missing or under 32 characters.
 */
export function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new AppError(
      500,
      "JWT_SECRET environment variable (minimum 32 characters) is required in production.",
      "SECURITY_CONFIG_ERROR"
    );
  }
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_DEV_SECRET;
}

export interface JwtUserPayload {
  id: number;
  email: string;
  role: "farmer" | "owner" | "admin";
  full_name: string;
  token_version: number;
}

export interface AuthenticatedRequest extends Request {
  user?: JwtUserPayload;
}

/**
 * Asynchronously hashes a plain-text password with bcrypt cost factor 10.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/**
 * Asynchronously verifies a plain-text password against a bcrypt hash.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Signs a 1-day JWT containing user identity and token_version for revocation support.
 */
export function signToken(user: JwtUserPayload): string {
  return jwt.sign(user, getJwtSecret(), { expiresIn: "1d" });
}

const jwtPayloadSchema = z.object({
  id: z.number().int().positive(),
  email: z.string().email(),
  role: z.enum(USER_ROLES),
  full_name: z.string(),
  token_version: z.number().int().nonnegative(),
});

/**
 * Verifies a JWT signature and returns the decoded user payload or null if invalid.
 */
export function verifyToken(token: string): JwtUserPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const parsed = jwtPayloadSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Express middleware enforcing valid non-revoked JWT authentication on protected routes.
 */
export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    next(new AppError(401, "Authentication required", "AUTH_REQUIRED"));
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    next(new AppError(401, "Invalid or expired session token", "INVALID_TOKEN"));
    return;
  }

  // Verify user still exists, is active, and token_version has not been revoked
  const userRow = db
    .prepare("SELECT id, role, is_active, token_version FROM users WHERE id = ?")
    .get(payload.id) as
    | { id: number; role: "farmer" | "owner" | "admin"; is_active: number; token_version: number }
    | undefined;

  if (!userRow || !userRow.is_active) {
    next(new AppError(403, "Account is inactive or unavailable", "ACCOUNT_INACTIVE"));
    return;
  }
  if (
    typeof payload.token_version !== "number" ||
    payload.token_version !== userRow.token_version
  ) {
    next(new AppError(401, "Session has been revoked. Please sign in again.", "TOKEN_REVOKED"));
    return;
  }

  req.user = {
    ...payload,
    role: userRow.role,
    token_version: userRow.token_version,
  };
  next();
}

/**
 * Express middleware attaching authenticated user context when a valid Bearer token is present.
 */
export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice("Bearer ".length).trim();
    const payload = verifyToken(token);
    if (payload) {
      const userRow = db
        .prepare("SELECT is_active, token_version FROM users WHERE id = ?")
        .get(payload.id) as { is_active: number; token_version: number } | undefined;
      if (
        userRow?.is_active &&
        typeof payload.token_version === "number" &&
        payload.token_version === userRow.token_version
      ) {
        req.user = payload;
      }
    }
  }
  next();
}

/**
 * Express middleware factory restricting access to one or more authorized user roles.
 */
export function requireRole(...roles: Array<"farmer" | "owner" | "admin">) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "Authentication required", "AUTH_REQUIRED"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, "Insufficient permissions for this action", "FORBIDDEN"));
      return;
    }
    next();
  };
}

/**
 * Extracts the verified authenticated user payload or throws 401 AUTH_REQUIRED if missing.
 */
export function getAuthenticatedUser(req: AuthenticatedRequest): JwtUserPayload {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_REQUIRED");
  }
  return req.user;
}
