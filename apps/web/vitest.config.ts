import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { setLocalAddresses } from "./tests/utils/set-local-addresses";
import { isSuiteOn } from "./tests/utils/suite-address";

if (isSuiteOn()) setLocalAddresses();

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    passWithNoTests: true,
    pool: "threads",
    fileParallelism: process.env.E2E === "1" ? false : true,
    globalSetup: process.env.E2E === "1" ? ["./tests/e2e/global-setup.ts"] : [],
    ...(process.env.E2E === "1" ? { hookTimeout: 40000, testTimeout: 60000 } : {}),
    ...(process.env.SUPABASE_INTEGRATION === "1" ? { hookTimeout: 30000, testTimeout: 30000 } : {}),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "server-only": path.resolve(__dirname, "tests/__mocks__/server-only.ts"),
    },
  },
});
