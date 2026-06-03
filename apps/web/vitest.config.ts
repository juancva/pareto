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
    // E2E teardown (afterEach) issues agent-browser commands that themselves
    // time out at 15s. Vitest's default 10s hookTimeout fires first and fails
    // the spec on teardown even though the test body passed. Give E2E hooks +
    // test bodies a generous window; unit runs keep vitest defaults (E2E unset).
    ...(process.env.E2E === "1" ? { hookTimeout: 40000, testTimeout: 60000 } : {}),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "server-only": path.resolve(__dirname, "tests/__mocks__/server-only.ts"),
    },
  },
});
