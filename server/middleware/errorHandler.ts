import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError, type ZodSchema } from "zod";

export interface AppErrorOptions {
  code?: string;
  details?: unknown;
  extra?: Record<string, unknown>;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly extra?: Record<string, unknown>;

  constructor(
    statusCode: number,
    message: string,
    codeOrOptions: string | AppErrorOptions = "APP_ERROR",
    details?: unknown
  ) {
    super(message);
    this.statusCode = statusCode;
    if (typeof codeOrOptions === "string") {
      this.code = codeOrOptions;
      this.details = details;
    } else {
      this.code = codeOrOptions.code ?? "APP_ERROR";
      this.details = codeOrOptions.details;
      this.extra = codeOrOptions.extra;
    }
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/**
 * Wraps synchronous or async route handlers so thrown errors forward cleanly to Express error middleware.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Middleware validating req.body against a Zod schema and rejecting invalid payloads with 400 VALIDATION_ERROR.
 */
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

/**
 * Middleware validating route parameters against a Zod schema and storing typed results on res.locals.params.
 */
export function validateParams<T>(schema: ZodSchema<T>): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.params ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue
        ? `${firstIssue.path.join(".") || "params"}: ${firstIssue.message}`
        : "Invalid route parameter.";
      next(new AppError(400, msg, "VALIDATION_ERROR", parsed.error.issues));
      return;
    }
    res.locals.params = parsed.data;
    next();
  };
}

/**
 * Middleware validating query string parameters against a Zod schema and storing typed results on res.locals.query.
 */
export function validateQuery<T>(schema: ZodSchema<T>): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.query ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue
        ? `${firstIssue.path.join(".") || "query"}: ${firstIssue.message}`
        : "Invalid query parameter.";
      next(new AppError(400, msg, "VALIDATION_ERROR", parsed.error.issues));
      return;
    }
    res.locals.query = parsed.data;
    next();
  };
}

/**
 * Catch-all middleware returning a structured 404 JSON error for unmatched /api routes.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Endpoint ${req.method} ${req.originalUrl} not found.`,
    code: "NOT_FOUND",
  });
}

/**
 * Centralized Express error handler serializing AppError, ZodError, and JSON syntax failures consistently.
 */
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
      ...(err.extra || {}),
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
