import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { getJwtSecret } from "../../server/auth.ts";
import { bodyAs, db, getDemoUserId, getTestApp } from "./testApp.ts";

interface AuthBody {
  token: string;
  user: {
    id: number;
  };
}

interface ErrorBody {
  code?: string;
}

describe("JWT Secret, Token Revocation, and Account Lockout", () => {
  const app = getTestApp();
  const suffix = Date.now();

  beforeAll(() => {
    expect(app).toBeDefined();
  });

  it("requires persistent strong JWT_SECRET in production mode", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = "production";
      process.env.JWT_SECRET = "too-short";
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);

      process.env.JWT_SECRET = "farmshare-prod-secret-minimum-32-characters-long";
      expect(getJwtSecret()).toBe("farmshare-prod-secret-minimum-32-characters-long");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.JWT_SECRET = prevSecret;
    }
  });

  it("revokes all existing JWT tokens on logout-all, password change, and admin deactivation", async () => {
    const revEmail = `revoke.${suffix}@farmshare.in`;
    const regRes = await request(app).post("/api/auth/register").send({
      full_name: "Token Revoke Tester",
      email: revEmail,
      phone: "+91 98400 77777",
      password: "InitialPass2025",
      role: "farmer",
      district: "Thanjavur",
    });
    expect(regRes.status).toBe(201);
    const regBody = bodyAs<AuthBody>(regRes);
    const token1 = regBody.token;
    const userId = regBody.user.id;

    const logoutAllRes = await request(app)
      .post("/api/auth/logout-all")
      .set("Authorization", `Bearer ${token1}`);
    expect(logoutAllRes.status).toBe(200);

    const afterLogout = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token1}`);
    expect(afterLogout.status).toBe(401);
    expect(bodyAs<ErrorBody>(afterLogout).code).toBe("TOKEN_REVOKED");

    const login2 = await request(app).post("/api/auth/login").send({
      email: revEmail,
      password: "InitialPass2025",
    });
    expect(login2.status).toBe(200);
    const token2 = bodyAs<AuthBody>(login2).token;

    const badChange = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${token2}`)
      .send({ current_password: "WrongPass123", new_password: "UpdatedPass2025" });
    expect(badChange.status).toBe(401);

    const okChange = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${token2}`)
      .send({ current_password: "InitialPass2025", new_password: "UpdatedPass2025" });
    expect(okChange.status).toBe(200);

    const afterChange = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token2}`);
    expect(afterChange.status).toBe(401);
    expect(bodyAs<ErrorBody>(afterChange).code).toBe("TOKEN_REVOKED");

    const login3 = await request(app).post("/api/auth/login").send({
      email: revEmail,
      password: "UpdatedPass2025",
    });
    expect(login3.status).toBe(200);
    const token3 = bodyAs<AuthBody>(login3).token;

    const prevAdmin = process.env.ENABLE_DEMO_ADMIN;
    process.env.ENABLE_DEMO_ADMIN = "true";
    try {
      const adminId = getDemoUserId("admin");
      const adminLogin = await request(app).post("/api/auth/demo-login").send({ userId: adminId });
      const adminToken = bodyAs<AuthBody>(adminLogin).token;

      const deactRes = await request(app)
        .patch(`/api/admin/users/${userId}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ is_active: false });
      expect(deactRes.status).toBe(200);

      await request(app)
        .patch(`/api/admin/users/${userId}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ is_active: true });

      const staleAfterReactivate = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token3}`);
      expect(staleAfterReactivate.status).toBe(401);
      expect(bodyAs<ErrorBody>(staleAfterReactivate).code).toBe("TOKEN_REVOKED");
    } finally {
      process.env.ENABLE_DEMO_ADMIN = prevAdmin;
    }
  });

  it("locks an email account for 15 minutes returning 429 after 10 failed logins", async () => {
    const lockEmail = `lockout.${suffix}@farmshare.in`;
    await request(app).post("/api/auth/register").send({
      full_name: "Lockout Tester",
      email: lockEmail,
      phone: "+91 98400 88888",
      password: "LockPassword2025",
      role: "farmer",
      district: "Thanjavur",
    });

    for (let i = 0; i < 10; i++) {
      const attempt = await request(app).post("/api/auth/login").send({
        email: lockEmail,
        password: "WrongPassword99",
      });
      expect(attempt.status).toBe(401);
    }

    const lockedRes = await request(app).post("/api/auth/login").send({
      email: lockEmail,
      password: "LockPassword2025",
    });
    expect(lockedRes.status).toBe(429);
    expect(bodyAs<ErrorBody>(lockedRes).code).toBe("ACCOUNT_LOCKED");
    expect(lockedRes.headers["retry-after"]).toBeTruthy();

    db.prepare("DELETE FROM login_lockouts WHERE email = ?").run(lockEmail);
  });
});
