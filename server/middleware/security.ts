import type { Request, Response, NextFunction, RequestHandler } from "express";
import helmet from "helmet";
import { db } from "../db.ts";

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

/**
 * Inspects actual file magic bytes to confirm uploaded images are genuine JPEG, PNG, or WebP.
 */
export function detectImageSignature(buffer: Buffer): "jpeg" | "png" | "webp" | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

/**
 * Strips EXIF/GPS/XMP/IPTC metadata chunks from JPEG, PNG, and WebP buffers without external native dependencies.
 */
export function stripImageMetadata(buffer: Buffer, format: "jpeg" | "png" | "webp"): Buffer {
  if (format === "jpeg") {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
    const chunks: Buffer[] = [buffer.subarray(0, 2)];
    let offset = 2;
    while (offset + 1 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      // Standalone markers (RST0-RST7, TEM, SOI, EOI)
      if (marker === 0xd9) {
        chunks.push(buffer.subarray(offset, offset + 2));
        break;
      }
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
        chunks.push(buffer.subarray(offset, offset + 2));
        offset += 2;
        continue;
      }
      // Start of Scan (0xDA) - remainder of stream is entropy-coded image data through EOI
      if (marker === 0xda) {
        chunks.push(buffer.subarray(offset));
        break;
      }
      if (offset + 4 > buffer.length) {
        chunks.push(buffer.subarray(offset));
        break;
      }
      const segLength = buffer.readUInt16BE(offset + 2);
      const nextOffset = offset + 2 + segLength;
      if (segLength < 2 || nextOffset > buffer.length) {
        chunks.push(buffer.subarray(offset));
        break;
      }
      // Strip APP1..APP15 (0xE1-0xEF: EXIF/GPS/XMP/IPTC) and COM (0xFE)
      const isMetadataMarker = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
      if (!isMetadataMarker) {
        chunks.push(buffer.subarray(offset, nextOffset));
      }
      offset = nextOffset;
    }
    return chunks.length > 1 ? Buffer.concat(chunks) : buffer;
  }

  if (format === "png") {
    if (buffer.length < 24) return buffer;
    const STRIP_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
    const chunks: Buffer[] = [buffer.subarray(0, 8)];
    let offset = 8;
    while (offset + 12 <= buffer.length) {
      const dataLen = buffer.readUInt32BE(offset);
      const chunkTotal = 12 + dataLen;
      if (offset + chunkTotal > buffer.length) {
        return buffer;
      }
      const chunkType = buffer.subarray(offset + 4, offset + 8).toString("ascii");
      if (!STRIP_CHUNKS.has(chunkType)) {
        chunks.push(buffer.subarray(offset, offset + chunkTotal));
      }
      offset += chunkTotal;
      if (chunkType === "IEND") break;
    }
    return Buffer.concat(chunks);
  }

  // WebP
  if (buffer.length < 16) return buffer;
  const STRIP_WEBP = new Set(["EXIF", "XMP "]);
  const keptSubchunks: Buffer[] = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const fourcc = buffer.subarray(offset, offset + 4).toString("ascii");
    const size = buffer.readUInt32LE(offset + 4);
    const paddedSize = size + (size % 2);
    const total = 8 + paddedSize;
    if (offset + total > buffer.length) {
      return buffer;
    }
    if (!STRIP_WEBP.has(fourcc)) {
      const slice = Buffer.from(buffer.subarray(offset, offset + total));
      if (fourcc === "VP8X" && slice.length >= 9) {
        // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) metadata flags
        slice[8] = slice[8] & ~0x0c;
      }
      keptSubchunks.push(slice);
    }
    offset += total;
  }
  const body = Buffer.concat(keptSubchunks);
  const out = Buffer.alloc(12 + body.length);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(4 + body.length, 4);
  out.write("WEBP", 8, "ascii");
  body.copy(out, 12);
  return out;
}
