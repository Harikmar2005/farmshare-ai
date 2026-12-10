import { Router } from "express";

import { type AuthenticatedRequest, getAuthenticatedUser, requireAuth } from "../auth.ts";
import { AppError, asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import { createRateLimiter } from "../middleware/security.ts";
import {
  buildUserResponse,
  changeUserPassword,
  isDemoAdminEnabled,
  isDemoLoginEnabled,
  listDemoAccounts,
  loginDemoAccount,
  loginWithPassword,
  type ProfileUpdateInput,
  type RegisterInput,
  registerUser,
  revokeAllTokens,
  updateUserProfile,
} from "../services/authService.ts";
import {
  changePasswordSchema,
  demoLoginSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "../validation/schemas.ts";

export { buildUserResponse, isDemoAdminEnabled, isDemoLoginEnabled };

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
    const body: unknown = req.body;
    const rawEmail =
      typeof body === "object" && body !== null && "email" in body ? body.email : undefined;
    const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
    return `${ip}:${email}`;
  },
});

/**
 * Creates the Express router for authentication, session revocation, and user profiles.
 */
export function createAuthRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get(
    "/demo-accounts",
    asyncHandler((_req, res) => {
      const accounts = listDemoAccounts();
      res.json({ accounts });
    })
  );

  router.post(
    "/register",
    authRateLimiter,
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const input = req.body as RegisterInput;
      const result = await registerUser(input);
      res.status(201).json(result);
    })
  );

  router.post(
    "/login",
    loginRateLimiter,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.body as { email: string; password: string };
      const outcome = await loginWithPassword(email, password);
      if ("lockedRetrySec" in outcome) {
        res.setHeader("Retry-After", String(outcome.lockedRetrySec));
        throw new AppError(
          429,
          "Account temporarily locked due to too many failed login attempts. Try again in 15 minutes.",
          "ACCOUNT_LOCKED"
        );
      }
      res.json(outcome);
    })
  );

  router.post(
    "/demo-login",
    authRateLimiter,
    validateBody(demoLoginSchema),
    asyncHandler((req, res) => {
      const { userId } = req.body as { userId: number };
      res.json(loginDemoAccount(userId));
    })
  );

  router.post(
    "/logout-all",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      revokeAllTokens(user.id);
      res.json({ ok: true, message: "All active sessions have been signed out." });
    })
  );

  router.post(
    "/change-password",
    requireAuth,
    validateBody(changePasswordSchema),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { current_password, new_password } = req.body as {
        current_password: string;
        new_password: string;
      };
      await changeUserPassword(user.id, current_password, new_password);
      res.json({
        ok: true,
        message: "Password updated. All previous sessions have been signed out.",
      });
    })
  );

  router.get(
    "/me",
    requireAuth,
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const userObj = buildUserResponse(user.id);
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
      const user = getAuthenticatedUser(req);
      const input = req.body as ProfileUpdateInput;
      const updated = updateUserProfile(user.id, user.role, input);
      res.json({ user: updated });
    })
  );

  return router;
}
