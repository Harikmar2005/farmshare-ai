import "@testing-library/jest-dom/vitest";

if (!process.env.DISABLE_RATE_LIMIT) {
  process.env.DISABLE_RATE_LIMIT = "true";
}
