import { defineConfig } from "@playwright/test";
import os from "os";
import path from "path";

const e2eDbPath = path.join(os.tmpdir(), `farmshare-e2e-${process.pid}.db`);

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3100",
    headless: true,
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_PATH ||
        "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    },
  },
  webServer: {
    command: `PORT=3100 FARMSHARE_DB_PATH=${e2eDbPath} DISABLE_RATE_LIMIT=true ENABLE_DEMO_ADMIN=true npx tsx server.ts`,
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
