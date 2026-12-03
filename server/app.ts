import express, { type Express } from "express";
import path from "path";
import { createApiRouter } from "./routes/index.ts";
import { securityHeadersMiddleware, corsMiddleware } from "./middleware/security.ts";
import { errorHandler } from "./middleware/errorHandler.ts";

export function createApp(): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.use(securityHeadersMiddleware);
  app.use(corsMiddleware);
  app.use(express.json({ limit: "2mb" }));
  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));
  app.use("/api", createApiRouter());
  app.use(errorHandler);

  return app;
}
