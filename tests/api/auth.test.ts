import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { verifyToken } from "../../server/auth.ts";
import { bodyAs, db, getDemoUserId, getTestApp } from "./testApp.ts";

interface AuthBody {
  token: string;
  code?: string;
  user: {
    id: number;
    role: string;
    profile: {
      district?: string;
      verification_status?: string;
      farm_size_acres?: number;
    };
  };
}

interface ErrorBody {
  code?: string;
  error?: string;
}

describe("Authentication, Registration, and JWT Security", () => {
  const app = getTestApp();
  const suffix = Date.now();
  const farmerEmail = `farmer.test.${suffix}@farmshare.in`;
  const ownerEmail = `owner.test.${suffix}@farmshare.in`;

  beforeAll(() => {
    expect(app).toBeDefined();
  });

  it("enforces strong password rules on registration", async () => {
    const weakRes = await request(app)
      .post("/api/auth/register")
      .send({
        full_name: "Test Farmer",
        email: `weak.${suffix}@farmshare.in`,
        phone: "+91 98400 10001",
        password: "short",
        role: "farmer",
        district: "Thanjavur",
      });
    expect(weakRes.status).toBe(400);
    expect(bodyAs<ErrorBody>(weakRes).code).toBe("VALIDATION_ERROR");

    const lettersOnlyRes = await request(app)
      .post("/api/auth/register")
      .send({
        full_name: "Test Farmer",
        email: `letters.${suffix}@farmshare.in`,
        phone: "+91 98400 10001",
        password: "onlyletters",
        role: "farmer",
        district: "Thanjavur",
      });
    expect(lettersOnlyRes.status).toBe(400);
  });

  it("blocks self-registration as admin", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        full_name: "Rogue Admin",
        email: `admin.reg.${suffix}@farmshare.in`,
        phone: "+91 98400 99999",
        password: "StrongPass99",
        role: "admin",
        district: "Chennai",
      });
    expect(res.status).toBe(400);
  });

  it("registers a new farmer and rejects duplicate email with 409", async () => {
    const res = await request(app).post("/api/auth/register").send({
      full_name: "Selvaraj Mani",
      email: farmerEmail,
      phone: "+91 98400 22222",
      password: "Harvest2025",
      role: "farmer",
      district: "Thanjavur",
      town: "Orathanadu",
      farm_size_acres: 4.5,
      primary_crops: "Paddy, Black Gram",
    });

    const regBody = bodyAs<AuthBody>(res);
    expect(res.status).toBe(201);
    expect(regBody.token).toBeTruthy();
    expect(regBody.user.role).toBe("farmer");
    expect(regBody.user.profile.district).toBe("Thanjavur");

    const dup = await request(app).post("/api/auth/register").send({
      full_name: "Selvaraj Duplicate",
      email: farmerEmail.toUpperCase(),
      phone: "+91 98400 22223",
      password: "Harvest2025",
      role: "farmer",
      district: "Thanjavur",
    });
    expect(dup.status).toBe(409);
    expect(bodyAs<ErrorBody>(dup).code).toBe("EMAIL_EXISTS");
  });

  it("registers a new owner with pending verification record", async () => {
    const res = await request(app).post("/api/auth/register").send({
      full_name: "Murugan Tractor Works",
      email: ownerEmail,
      phone: "+91 98400 33333",
      password: "OwnerPass2025",
      role: "owner",
      district: "Madurai",
      business_name: "Vaigai Rentals",
    });
    const ownerBody = bodyAs<AuthBody>(res);
    expect(res.status).toBe(201);
    expect(ownerBody.user.role).toBe("owner");
    expect(ownerBody.user.profile.verification_status).toBe("pending");
  });

  it("logs in with valid credentials and rejects wrong password", async () => {
    const okRes = await request(app).post("/api/auth/login").send({
      email: farmerEmail,
      password: "Harvest2025",
    });
    expect(okRes.status).toBe(200);
    expect(bodyAs<AuthBody>(okRes).token).toBeTruthy();

    const badRes = await request(app).post("/api/auth/login").send({
      email: farmerEmail,
      password: "WrongPassword123",
    });
    expect(badRes.status).toBe(401);
    expect(bodyAs<ErrorBody>(badRes).code).toBe("INVALID_CREDENTIALS");
  });

  it("supports demo-login only for non-admin demo accounts by default and supports profile updates", async () => {
    const listRes = await request(app).get("/api/auth/demo-accounts");
    const listBody = bodyAs<{ accounts: Array<{ role: string }> }>(listRes);
    expect(listRes.status).toBe(200);
    expect(listBody.accounts.length).toBeGreaterThanOrEqual(15);
    expect(listBody.accounts.some((a) => a.role === "admin")).toBe(false);

    const farmerId = getDemoUserId("farmer");
    const demoLoginRes = await request(app).post("/api/auth/demo-login").send({ userId: farmerId });
    expect(demoLoginRes.status).toBe(200);
    const token = bodyAs<AuthBody>(demoLoginRes).token;

    const meRes = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(bodyAs<AuthBody>(meRes).user.id).toBe(farmerId);

    const updateRes = await request(app)
      .put("/api/auth/profile")
      .set("Authorization", `Bearer ${token}`)
      .send({ farm_size_acres: 5.5, primary_crops: "Paddy, Banana" });
    expect(updateRes.status).toBe(200);
    expect(bodyAs<AuthBody>(updateRes).user.profile.farm_size_acres).toBe(5.5);

    const nonDemo = db.prepare("SELECT id FROM users WHERE email = ?").get(farmerEmail) as {
      id: number;
    };
    const blockedDemo = await request(app)
      .post("/api/auth/demo-login")
      .send({ userId: nonDemo.id });
    expect(blockedDemo.status).toBe(404);
  });

  it("gates demo-login in production and blocks demo admin login unless ENABLE_DEMO_ADMIN=true", async () => {
    const adminId = getDemoUserId("admin");
    const farmerId = getDemoUserId("farmer");
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDemo = process.env.ENABLE_DEMO_LOGIN;
    const prevAdmin = process.env.ENABLE_DEMO_ADMIN;

    try {
      delete process.env.ENABLE_DEMO_ADMIN;
      const blockedAdmin = await request(app)
        .post("/api/auth/demo-login")
        .send({ userId: adminId });
      expect(blockedAdmin.status).toBe(403);
      expect(bodyAs<ErrorBody>(blockedAdmin).code).toBe("DEMO_ADMIN_DISABLED");

      process.env.ENABLE_DEMO_ADMIN = "true";
      const okAdmin = await request(app).post("/api/auth/demo-login").send({ userId: adminId });
      expect(okAdmin.status).toBe(200);

      process.env.NODE_ENV = "production";
      process.env.JWT_SECRET = "farmshare-prod-secret-minimum-32-characters-long";
      delete process.env.ENABLE_DEMO_LOGIN;

      const prodList = await request(app).get("/api/auth/demo-accounts");
      expect(prodList.status).toBe(404);

      const prodLogin = await request(app).post("/api/auth/demo-login").send({ userId: farmerId });
      expect(prodLogin.status).toBe(404);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.ENABLE_DEMO_LOGIN = prevDemo;
      process.env.ENABLE_DEMO_ADMIN = prevAdmin;
      delete process.env.JWT_SECRET;
    }
  });

  it("enforces 5/min IP+email login rate limiting and issues 1-day JWTs", async () => {
    const prevDisable = process.env.DISABLE_RATE_LIMIT;
    process.env.DISABLE_RATE_LIMIT = "false";
    try {
      const rateEmail = `ratelimit.${suffix}@farmshare.in`;
      for (let i = 0; i < 5; i++) {
        const res = await request(app).post("/api/auth/login").send({
          email: rateEmail,
          password: "WrongPassword99",
        });
        expect(res.status).toBe(401);
      }
      const blocked = await request(app).post("/api/auth/login").send({
        email: rateEmail,
        password: "WrongPassword99",
      });
      expect(blocked.status).toBe(429);
      expect(bodyAs<ErrorBody>(blocked).code).toBe("RATE_LIMIT_EXCEEDED");

      const otherLogin = await request(app).post("/api/auth/login").send({
        email: farmerEmail,
        password: "Harvest2025",
      });
      expect(otherLogin.status).toBe(200);
      const token = bodyAs<AuthBody>(otherLogin).token;
      const decoded = JSON.parse(
        Buffer.from(token.split(".")[1], "base64url").toString("utf8")
      ) as { iat: number; exp: number };
      expect(decoded.exp - decoded.iat).toBe(86400);
    } finally {
      process.env.DISABLE_RATE_LIMIT = prevDisable;
    }
  });

  it("rejects missing or invalid JWT tokens and rejects deactivated users immediately", async () => {
    const noAuth = await request(app).get("/api/auth/me");
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer invalid.jwt.token");
    expect(badAuth.status).toBe(401);

    expect(verifyToken("not-a-jwt")).toBeNull();

    const loginRes = await request(app).post("/api/auth/login").send({
      email: ownerEmail,
      password: "OwnerPass2025",
    });
    const loginBody = bodyAs<AuthBody>(loginRes);
    const ownerToken = loginBody.token;
    const ownerId = loginBody.user.id;

    db.prepare("UPDATE users SET is_active = 0 WHERE id = ?").run(ownerId);
    const blockedMe = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(blockedMe.status).toBe(403);
    expect(bodyAs<ErrorBody>(blockedMe).code).toBe("ACCOUNT_INACTIVE");

    db.prepare("UPDATE users SET is_active = 1 WHERE id = ?").run(ownerId);
  });
});
