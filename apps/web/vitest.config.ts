import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { setLocalAddresses } from "./tests/utils/set-local-addresses";
import { isSuiteOn } from "./tests/utils/suite-address";
import { ShardsOfEqualSize } from "./tests/utils/shards-of-equal-size";

const e2e = process.env.E2E === "1";
if (isSuiteOn()) setLocalAddresses();

export default defineConfig({
  plugins: [react()],
  test: {
    environment: isSuiteOn() ? "node" : "jsdom",
    globals: true,
    sequence: { sequencer: ShardsOfEqualSize },
    setupFiles: [e2e ? "./tests/e2e/global-setup.ts" : "./vitest.setup.ts"],
    pool: e2e ? "forks" : "threads",
    ...(e2e ? { maxWorkers: 2, hookTimeout: 40000, testTimeout: 60000 } : {}),
    ...(process.env.SUPABASE_INTEGRATION === "1"
      ? {
          globalSetup: "./tests/integration/global-setup.ts",
          hookTimeout: 30000,
          testTimeout: 30000,
        }
      : {}),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "server-only": path.resolve(__dirname, "tests/__mocks__/server-only.ts"),
    },
  },
});
