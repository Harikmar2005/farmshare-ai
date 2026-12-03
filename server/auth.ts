import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { db } from "./db.ts";
import { AppError } from "./middleware/errorHandler.ts";

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString("hex");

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
}

export interface AuthenticatedRequest extends Request {
  user?: JwtUserPayload;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(user: JwtUserPayload): string {
  return jwt.sign(user, getJwtSecret(), { expiresIn: "1d" });
}

export function verifyToken(token: string): JwtUserPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (typeof decoded === "object" && decoded !== null && "id" in decoded && "role" in decoded) {
      return decoded as JwtUserPayload;
    }
    return null;
  } catch {
    return null;
  }
}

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

  // Verify user still exists and has not been deactivated by an admin
  const userRow = db
    .prepare("SELECT id, role, is_active FROM users WHERE id = ?")
    .get(payload.id) as { id: number; role: "farmer" | "owner" | "admin"; is_active: number } | undefined;

  if (!userRow || !userRow.is_active) {
    next(new AppError(403, "Account is inactive or unavailable", "ACCOUNT_INACTIVE"));
    return;
  }

  req.user = {
    ...payload,
    role: userRow.role,
  };
  next();
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice("Bearer ".length).trim();
    const payload = verifyToken(token);
    if (payload) {
      const userRow = db
        .prepare("SELECT is_active FROM users WHERE id = ?")
        .get(payload.id) as { is_active: number } | undefined;
      if (userRow?.is_active) {
        req.user = payload;
      }
    }
  }
  next();
}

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
