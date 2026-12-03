import fs from "fs";
import path from "path";
import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import { getTestApp, getDemoUserId } from "./testApp.ts";
import { detectImageSignature, createRateLimiter } from "../../server/middleware/security.ts";

describe("Security Hardening: Headers, CORS, Rate Limiting, and Magic-Byte Uploads", () => {
  const app = getTestApp();
  const createdUploads: string[] = [];

  afterAll(() => {
    for (const urlPath of createdUploads) {
      const filename = path.basename(urlPath);
      const fullPath = path.resolve(process.cwd(), "uploads", filename);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
  });

  it("sets strict Helmet HTTP security headers including CSP without breaking iframe compatibility", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-dns-prefetch-control"]).toBe("off");
    expect(res.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(res.headers["permissions-policy"]).toContain("geolocation=(self)");
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["content-security-policy"]).toContain("https://*.tile.openstreetmap.org");
    expect(res.headers["content-security-policy"]).toContain("script-src 'self'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-frame-options"]).toBeUndefined();

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodRes = await request(app).get("/api/health");
      expect(prodRes.headers["content-security-policy"]).toContain("script-src 'self';");
      expect(prodRes.headers["content-security-policy"]).toContain("connect-src 'self'");
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it("allows trusted origins and blocks untrusted cross-origin API requests", async () => {
    const allowed = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:3000");
    expect(allowed.status).toBe(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");

    const blocked = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil-attacker.example.com");
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("CORS_FORBIDDEN");
  });

  it("returns 404 JSON for unknown API routes and 400 for malformed JSON", async () => {
    const notFound = await request(app).get("/api/nonexistent-endpoint");
    expect(notFound.status).toBe(404);
    expect(notFound.body.code).toBe("NOT_FOUND");

    const badJson = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad-json");
    expect(badJson.status).toBe(400);
    expect(badJson.body.code).toBe("INVALID_JSON");
  });

  it("enforces sliding-window rate limiting when enabled", async () => {
    const prev = process.env.DISABLE_RATE_LIMIT;
    process.env.DISABLE_RATE_LIMIT = "false";
    try {
      const limiter = createRateLimiter({
        windowMs: 60000,
        maxRequests: 2,
        keyPrefix: "unit-rl",
      });
      const statuses: number[] = [];
      for (let i = 0; i < 3; i++) {
        let status = 200;
        let nextCalled = false;
        const req = { ip: "10.0.0.99", socket: { remoteAddress: "10.0.0.99" } } as never;
        const res = {
          setHeader: () => {},
          status: (s: number) => {
            status = s;
            return { json: () => {} };
          },
        } as never;
        limiter(req, res, () => {
          nextCalled = true;
        });
        statuses.push(nextCalled ? 200 : status);
      }
      expect(statuses).toEqual([200, 200, 429]);
    } finally {
      process.env.DISABLE_RATE_LIMIT = prev;
    }
  });

  it("detects authentic JPEG, PNG, and WebP magic bytes and rejects fake payloads", async () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webpBuf = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from("WEBP", "ascii"),
    ]);
    const htmlBuf = Buffer.from("<script>alert(1)</script>");

    expect(detectImageSignature(jpegBuf)).toBe("jpeg");
    expect(detectImageSignature(pngBuf)).toBe("png");
    expect(detectImageSignature(webpBuf)).toBe("webp");
    expect(detectImageSignature(htmlBuf)).toBeNull();

    // Test actual HTTP upload endpoint with owner token
    const ownerId = getDemoUserId("owner");
    const loginRes = await request(app).post("/api/auth/demo-login").send({ userId: ownerId });
    const ownerToken = loginRes.body.token as string;

    // Spoofed .jpg containing HTML script must be rejected and deleted
    const spoofedRes = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("image", Buffer.from("<html>malicious</html>"), {
        filename: "fake.jpg",
        contentType: "image/jpeg",
      });
    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.code).toBe("INVALID_FILE_CONTENT");

    // Genuine PNG signature must succeed
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const okRes = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("image", validPng, {
        filename: "tractor.png",
        contentType: "image/png",
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.format).toBe("png");
    expect(okRes.body.image_url).toMatch(/^\/uploads\/equip_.*\.png$/);
    createdUploads.push(okRes.body.image_url);
  });
});
