import { defineConfig } from "vitest/config";

// Unit tests for pure logic (i18n parity, label/format helpers, offline
// download helpers). Browser-dependent flows are covered by the E2E suite.
export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});