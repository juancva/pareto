import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    passWithNoTests: true,
    pool: "threads",
    // WHY: E2E specs share one browser, so parallel files would collide.
    fileParallelism: process.env.E2E === "1" ? false : true,
    globalSetup: process.env.E2E === "1" ? ["./tests/e2e/global-setup.ts"] : [],
    ...(process.env.E2E === "1" ? { hookTimeout: 40000, testTimeout: 60000 } : {}),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "server-only": path.resolve(__dirname, "tests/__mocks__/server-only.ts"),
    },
  },
});
