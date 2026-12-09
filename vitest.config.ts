import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./tests/globalSetup.ts"],
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/api/**/*.test.ts", "tests/frontend/**/*.test.{ts,tsx}"],
    environment: "node",
    testTimeout: 15000,
    coverage: {
      provider: "v8",
      include: ["server/**/*.ts"],
      exclude: ["server/types.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        lines: 90,
        branches: 80,
      },
    },
  },
});
