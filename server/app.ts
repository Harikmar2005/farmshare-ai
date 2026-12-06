import express, { type Express } from "express";
import compression from "compression";
import path from "path";
import { createApiRouter } from "./routes/index.ts";
import {
  helmetMiddleware,
  securityHeadersMiddleware,
  corsMiddleware,
} from "./middleware/security.ts";
import { requestLoggerMiddleware } from "./middleware/requestLogger.ts";
import { errorHandler } from "./middleware/errorHandler.ts";

/**
 * Builds and configures the Express application with security headers, compression, logging, static uploads, and API routes.
 */
export function createApp(): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.use(requestLoggerMiddleware);
  app.use(helmetMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(corsMiddleware);
  app.use(compression());
  app.use(express.json({ limit: "2mb" }));
  app.use(
    "/uploads",
    express.static(path.resolve(process.cwd(), "uploads"), {
      dotfiles: "deny",
      setHeaders: (res, filePath) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        const ext = path.extname(filePath).toLowerCase();
        if (ext === ".jpg" || ext === ".jpeg" || ext === ".png" || ext === ".webp") {
          res.setHeader("Content-Disposition", "inline");
        } else {
          res.setHeader("Content-Disposition", "attachment");
        }
      },
    })
  );
  app.use("/api", createApiRouter());
  app.use(errorHandler);

  return app;
}
