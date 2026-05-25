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
    // E2E specs share a single agent-browser (one Chrome). Running spec files
    // in parallel makes two tests drive the same browser at once and they
    // collide, so disable file parallelism for E2E only. The globalSetup warms
    // the daemon so the first spec does not race a cold start. Unit runs are
    // unaffected (E2E unset).
    fileParallelism: process.env.E2E === "1" ? false : true,
    globalSetup: process.env.E2E === "1" ? ["./tests/e2e/global-setup.ts"] : [],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "server-only": path.resolve(__dirname, "tests/__mocks__/server-only.ts"),
    },
  },
});
