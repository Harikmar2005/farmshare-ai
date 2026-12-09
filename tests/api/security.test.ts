import fs from "fs";
import path from "path";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";

import {
  createRateLimiter,
  detectImageSignature,
  stripImageMetadata,
} from "../../server/middleware/security.ts";
import { bodyAs, getDemoUserId, getDemoUserToken, getTestApp } from "./testApp.ts";

interface CodeBody {
  code?: string;
}

interface UploadBody {
  format: string;
  image_url: string;
}

describe("Security Hardening: Headers, CORS, Rate Limiting, Validation, and Metadata-Stripped Uploads", () => {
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

  it("sets strict Helmet HTTP security headers including style-src without unsafe-inline, COEP, Permissions-Policy, and Cache-Control", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-dns-prefetch-control"]).toBe("off");
    expect(res.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(res.headers["permissions-policy"]).toContain("geolocation=(self)");
    expect(res.headers["cross-origin-embedder-policy"]).toBe("require-corp");
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["content-security-policy"]).toContain("https://*.tile.openstreetmap.org");
    expect(res.headers["content-security-policy"]).toContain("script-src 'self'");
    expect(res.headers["content-security-policy"]).toContain(
      "style-src 'self' https://fonts.googleapis.com"
    );
    expect(res.headers["content-security-policy"]).not.toMatch(/style-src [^;]*'unsafe-inline'/);
    expect(res.headers["content-security-policy"]).toContain("style-src-attr 'unsafe-inline'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-frame-options"]).toBeUndefined();

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodRes = await request(app).get("/api/health");
      expect(prodRes.headers["content-security-policy"]).toContain("script-src 'self';");
      expect(prodRes.headers["content-security-policy"]).toContain(
        "style-src-elem 'self' https://fonts.googleapis.com;"
      );
      expect(prodRes.headers["content-security-policy"]).toContain("connect-src 'self'");
    } finally {
      process.env.NODE_ENV = prevEnv;
    }

    const farmerToken = getDemoUserToken("farmer");
    const authRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(authRes.headers["cache-control"]).toBe("no-store");

    const bookingsRes = await request(app)
      .get("/api/bookings")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(bookingsRes.headers["cache-control"]).toBe("no-store");
  });

  it("allows trusted origins and blocks untrusted cross-origin API requests", async () => {
    const allowed = await request(app).get("/api/health").set("Origin", "http://localhost:3000");
    expect(allowed.status).toBe(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");

    const blocked = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil-attacker.example.com");
    expect(blocked.status).toBe(403);
    expect(bodyAs<CodeBody>(blocked).code).toBe("CORS_FORBIDDEN");
  });

  it("returns 404 JSON for unknown API routes and 400 for malformed JSON, params, and queries", async () => {
    const notFound = await request(app).get("/api/nonexistent-endpoint");
    expect(notFound.status).toBe(404);
    expect(bodyAs<CodeBody>(notFound).code).toBe("NOT_FOUND");

    const badJson = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad-json");
    expect(badJson.status).toBe(400);
    expect(bodyAs<CodeBody>(badJson).code).toBe("INVALID_JSON");

    const badId = await request(app).get("/api/equipment/not-an-id");
    expect(badId.status).toBe(400);
    expect(bodyAs<CodeBody>(badId).code).toBe("VALIDATION_ERROR");

    const badQuery = await request(app).get("/api/equipment?page=-5&sort=hacked");
    expect(badQuery.status).toBe(400);
    expect(bodyAs<CodeBody>(badQuery).code).toBe("VALIDATION_ERROR");

    const farmerToken = getDemoUserToken("farmer");
    const badBookingQuery = await request(app)
      .get("/api/bookings?limit=9999")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(badBookingQuery.status).toBe(400);
    expect(bodyAs<CodeBody>(badBookingQuery).code).toBe("VALIDATION_ERROR");
  });

  it("enforces SQLite-backed sliding-window rate limiting shared across limiter instances", () => {
    const prev = process.env.DISABLE_RATE_LIMIT;
    process.env.DISABLE_RATE_LIMIT = "false";
    try {
      const prefix = `unit-rl-${Date.now()}`;
      const limiterA = createRateLimiter({
        windowMs: 60000,
        maxRequests: 2,
        keyPrefix: prefix,
      });
      const limiterB = createRateLimiter({
        windowMs: 60000,
        maxRequests: 2,
        keyPrefix: prefix,
      });

      const runOnce = (limiter: ReturnType<typeof createRateLimiter>) => {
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
        return nextCalled ? 200 : status;
      };

      expect(runOnce(limiterA)).toBe(200);
      expect(runOnce(limiterB)).toBe(200);
      expect(runOnce(limiterB)).toBe(429);
    } finally {
      process.env.DISABLE_RATE_LIMIT = prev;
    }
  });

  it("strips EXIF/GPS/XMP metadata from JPEG, PNG, and WebP buffers", () => {
    const exifPayload = Buffer.from("Exif\0\0GPS_COORDINATES_SECRET", "ascii");
    const app1 = Buffer.concat([
      Buffer.from([0xff, 0xe1]),
      Buffer.from([(exifPayload.length + 2) >> 8, (exifPayload.length + 2) & 0xff]),
      exifPayload,
    ]);
    const jpegWithExif = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      app1,
      Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xff, 0xd9]),
    ]);
    const cleanJpeg = stripImageMetadata(jpegWithExif, "jpeg");
    expect(detectImageSignature(cleanJpeg)).toBe("jpeg");
    expect(cleanJpeg.includes(Buffer.from("GPS_COORDINATES_SECRET"))).toBe(false);

    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ihdr = Buffer.from([0, 0, 0, 1, 0x49, 0x48, 0x44, 0x52, 0x41, 0, 0, 0, 0]);
    const exifData = Buffer.from("EXIF_CAMERA_DATA");
    const exifChunk = Buffer.concat([
      Buffer.from([0, 0, 0, exifData.length]),
      Buffer.from("eXIf", "ascii"),
      exifData,
      Buffer.from([0, 0, 0, 0]),
    ]);
    const iend = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
    const pngWithExif = Buffer.concat([pngSig, ihdr, exifChunk, iend]);
    const cleanPng = stripImageMetadata(pngWithExif, "png");
    expect(detectImageSignature(cleanPng)).toBe("png");
    expect(cleanPng.includes(Buffer.from("EXIF_CAMERA_DATA"))).toBe(false);

    const vp8xPayload = Buffer.from([0x0c, 0, 0, 0, 1, 0, 0, 1, 0, 0]);
    const vp8xChunk = Buffer.concat([
      Buffer.from("VP8X", "ascii"),
      Buffer.from([10, 0, 0, 0]),
      vp8xPayload,
    ]);
    const webpExifData = Buffer.from("WEBP_EXIF_GPS!");
    const webpExifChunk = Buffer.concat([
      Buffer.from("EXIF", "ascii"),
      Buffer.from([webpExifData.length, 0, 0, 0]),
      webpExifData,
    ]);
    const webpBody = Buffer.concat([vp8xChunk, webpExifChunk]);
    const webpHeader = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([4 + webpBody.length, 0, 0, 0]),
      Buffer.from("WEBP", "ascii"),
    ]);
    const cleanWebp = stripImageMetadata(Buffer.concat([webpHeader, webpBody]), "webp");
    expect(detectImageSignature(cleanWebp)).toBe("webp");
    expect(cleanWebp.includes(Buffer.from("WEBP_EXIF_GPS!"))).toBe(false);
  });

  it("detects authentic JPEG, PNG, and WebP magic bytes, rejects fake payloads, and serves uploads with safe headers", async () => {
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

    const ownerId = getDemoUserId("owner");
    const loginRes = await request(app).post("/api/auth/demo-login").send({ userId: ownerId });
    const ownerToken = bodyAs<{ token: string }>(loginRes).token;

    const spoofedRes = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("image", Buffer.from("<html>malicious</html>"), {
        filename: "fake.jpg",
        contentType: "image/jpeg",
      });
    expect(spoofedRes.status).toBe(400);
    expect(bodyAs<CodeBody>(spoofedRes).code).toBe("INVALID_FILE_CONTENT");

    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90,
      0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const okRes = await request(app)
      .post("/api/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("image", validPng, {
        filename: "tractor.png",
        contentType: "image/png",
      });
    const okBody = bodyAs<UploadBody>(okRes);
    expect(okRes.status).toBe(201);
    expect(okBody.format).toBe("png");
    expect(okBody.image_url).toMatch(/^\/uploads\/equip_.*\.png$/);
    createdUploads.push(okBody.image_url);

    const serveRes = await request(app).get(okBody.image_url);
    expect(serveRes.status).toBe(200);
    expect(serveRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(serveRes.headers["content-disposition"]).toBe("inline");
  });
});
