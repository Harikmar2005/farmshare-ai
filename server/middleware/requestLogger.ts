import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Structured HTTP request logger that attaches a unique X-Request-Id header
 * and logs method, path, status code, and duration without leaking credentials, tokens, or PII.
 */
export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.headers["x-request-id"];
  const requestId =
    typeof incomingId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  res.setHeader("X-Request-Id", requestId);
  res.locals.requestId = requestId;

  if (process.env.NODE_ENV === "test") {
    next();
    return;
  }

  const startMs = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startMs;
    const entry = {
      level: res.statusCode >= 500 ? "error" : "info",
      requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs,
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  });

  next();
}
