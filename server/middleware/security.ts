import type { NextFunction, Request, RequestHandler, Response } from "express";
import helmet from "helmet";

import { db } from "../db.ts";
export { detectImageSignature, stripImageMetadata } from "../lib/imageMetadata.ts";

function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>(["http://localhost:3000", "http://127.0.0.1:3000"]);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== "MY_APP_URL") {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const extraOrigins = process.env.ALLOWED_ORIGINS?.split(",") || [];
  for (const orig of extraOrigins) {
    const trimmed = orig.trim();
    if (trimmed) origins.add(trimmed);
  }
  return origins;
}

function buildHelmet(isProduction: boolean): RequestHandler {
  return helmet({
    frameguard: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:", "https://*.tile.openstreetmap.org"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        styleSrcElem: isProduction
          ? ["'self'", "https://fonts.googleapis.com"]
          : ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        styleSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        connectSrc: isProduction ? ["'self'"] : ["'self'", "ws:", "wss:"],
        scriptSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-inline'"],
        frameAncestors: null,
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    hsts: { maxAge: 31536000, includeSubDomains: true },
  });
}

const prodHelmet = buildHelmet(true);
const devHelmet = buildHelmet(false);

export const helmetMiddleware: RequestHandler = (req, res, next) => {
  const activeHelmet = process.env.NODE_ENV === "production" ? prodHelmet : devHelmet;
  activeHelmet(req, res, next);
};

/**
 * Applies Permissions-Policy and safe Cross-Origin-Embedder-Policy headers on API responses.
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Permissions-Policy", "camera=(), geolocation=(self), microphone=(self)");
  if (req.path.startsWith("/api")) {
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  }
  next();
}

/**
 * Enforces an origin allowlist for browser CORS requests while blocking untrusted cross-origin API calls.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  const allowed = getAllowedOrigins();
  const hostOrigin = req.headers.host ? `${req.protocol}://${req.headers.host}` : "";

  if (allowed.has(origin) || (hostOrigin && origin === hostOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  if (req.path.startsWith("/api")) {
    res
      .status(403)
      .json({ error: "Cross-origin request blocked by policy.", code: "CORS_FORBIDDEN" });
    return;
  }
  next();
}

let rateLimitTableReady = false;
function ensureRateLimitTable(): void {
  if (rateLimitTableReady) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);
  `);
  rateLimitTableReady = true;
}

/**
 * Creates a SQLite-backed sliding-window rate limiter shared across server restarts and workers.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  keyGenerator?: (req: Request) => string;
}): RequestHandler {
  const pruneExpired = (now: number) => {
    try {
      ensureRateLimitTable();
      db.prepare("DELETE FROM rate_limits WHERE reset_at <= ?").run(now);
    } catch {
      // Ignore cleanup errors on shutdown
    }
  };

  const cleanupMs = Math.max(5_000, Math.min(options.windowMs, 60_000));
  const timer = setInterval(() => pruneExpired(Date.now()), cleanupMs);
  timer.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    if (process.env.DISABLE_RATE_LIMIT === "true") {
      next();
      return;
    }

    ensureRateLimitTable();
    const now = Date.now();
    const clientKey = options.keyGenerator
      ? options.keyGenerator(req)
      : req.ip || req.socket.remoteAddress || "unknown";
    const key = `${options.keyPrefix}:${clientKey}`;

    const checkTx = db.transaction((): { allowed: boolean; resetAt: number } => {
      const existing = db
        .prepare("SELECT count, reset_at FROM rate_limits WHERE key = ?")
        .get(key) as { count: number; reset_at: number } | undefined;

      if (!existing || existing.reset_at <= now) {
        const resetAt = now + options.windowMs;
        db.prepare(
          "INSERT OR REPLACE INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)"
        ).run(key, resetAt);
        return { allowed: true, resetAt };
      }

      const nextCount = existing.count + 1;
      db.prepare("UPDATE rate_limits SET count = ? WHERE key = ?").run(nextCount, key);
      if (nextCount > options.maxRequests) {
        return { allowed: false, resetAt: existing.reset_at };
      }
      return { allowed: true, resetAt: existing.reset_at };
    });

    const outcome = checkTx();
    if (!outcome.allowed) {
      const retrySec = Math.max(1, Math.ceil((outcome.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retrySec));
      res.status(429).json({
        error: "Too many requests. Please try again shortly.",
        code: "RATE_LIMIT_EXCEEDED",
      });
      return;
    }

    next();
  };
}
