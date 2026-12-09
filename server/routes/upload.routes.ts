import crypto from "crypto";
import { Router } from "express";
import fs from "fs";
import multer from "multer";
import path from "path";

import { requireAuth, requireRole } from "../auth.ts";
import { AppError } from "../middleware/errorHandler.ts";
import { detectImageSignature, stripImageMetadata } from "../middleware/security.ts";

const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME[file.mimetype] || ".jpg";
      cb(null, `equip_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error("Only JPEG, PNG, and WebP images up to 5 MB are allowed."));
    }
  },
});

/**
 * Creates the Express router handling secure equipment photo uploads with magic-byte verification and EXIF stripping.
 */
export function createUploadRouter(): Router {
  const router = Router();

  router.post("/upload", requireAuth, requireRole("owner", "admin"), (req, res, next) => {
    upload.single("image")(req, res, (err) => {
      if (err) {
        const message = err instanceof Error ? err.message : "File upload failed.";
        next(new AppError(400, message, "UPLOAD_ERROR"));
        return;
      }
      if (!req.file) {
        next(new AppError(400, "No image file provided.", "NO_FILE"));
        return;
      }

      const resolved = path.resolve(UPLOADS_DIR, req.file.filename);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        next(new AppError(400, "Invalid file path.", "INVALID_PATH"));
        return;
      }

      try {
        const rawBuffer = fs.readFileSync(resolved);
        const detected = detectImageSignature(rawBuffer);
        if (!detected) {
          fs.unlinkSync(resolved);
          next(
            new AppError(
              400,
              "Uploaded file content does not match a valid JPEG, PNG, or WebP image.",
              "INVALID_FILE_CONTENT"
            )
          );
          return;
        }

        const sanitizedBuffer = stripImageMetadata(rawBuffer, detected);
        fs.writeFileSync(resolved, sanitizedBuffer);

        res.status(201).json({ image_url: `/uploads/${req.file.filename}`, format: detected });
      } catch (fsErr) {
        next(fsErr);
      }
    });
  });

  return router;
}
