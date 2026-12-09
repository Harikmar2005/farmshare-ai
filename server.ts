import "dotenv/config";

import express from "express";
import fs from "fs";
import path from "path";

import { createApp } from "./server/app.ts";
import { db, initSchema, optimizeDatabase } from "./server/db.ts";
import { seedDatabase } from "./server/seed.ts";

async function startServer() {
  initSchema();
  await seedDatabase();
  optimizeDatabase();

  const app = createApp();
  const PORT = Number(process.env.PORT || 3000);

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(
      "/assets",
      express.static(path.resolve(distDir, "assets"), {
        maxAge: "365d",
        immutable: true,
      })
    );
    app.use(
      "/src/assets",
      express.static(path.resolve(distDir, "src/assets"), {
        maxAge: "365d",
        immutable: true,
      })
    );
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.resolve(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    process.stdout.write(`FarmShare AI server running at http://0.0.0.0:${PORT}\n`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.stdout.write(`Received ${signal}, shutting down FarmShare AI gracefully...\n`);

    const forceTimer = setTimeout(() => {
      console.error("Forced shutdown after timeout.");
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close((err) => {
      try {
        db.close();
      } catch {
        // Ignore DB close errors during shutdown
      }
      if (err) {
        console.error("Error while closing HTTP server:", err);
        process.exit(1);
      }
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((err) => {
  console.error("Failed to start FarmShare AI server:", err);
  process.exit(1);
});
