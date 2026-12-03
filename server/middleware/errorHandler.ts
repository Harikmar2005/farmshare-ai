import type { Request, Response, NextFunction, RequestHandler } from "express";
import { ZodError, type ZodSchema } from "zod";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, code = "APP_ERROR", details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function validateBody<T>(schema: ZodSchema<T>): RequestHandler {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue
        ? `${firstIssue.path.join(".") || "body"}: ${firstIssue.message}`
        : "Invalid request payload.";
      next(new AppError(400, msg, "VALIDATION_ERROR", parsed.error.issues));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Endpoint ${req.method} ${req.originalUrl} not found.`,
    code: "NOT_FOUND",
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details && process.env.NODE_ENV !== "production" ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: err.issues[0]?.message || "Validation failed.",
      code: "VALIDATION_ERROR",
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      error: "Malformed JSON request body.",
      code: "INVALID_JSON",
    });
    return;
  }

  const message =
    process.env.NODE_ENV === "production"
      ? "An unexpected internal error occurred."
      : err instanceof Error
      ? err.message
      : "Internal server error.";

  res.status(500).json({
    error: message,
    code: "INTERNAL_ERROR",
  });
}
