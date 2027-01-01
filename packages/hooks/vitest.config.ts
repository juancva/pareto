import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "happy-dom",
    setupFiles: ["./tests/vitest.setup.ts"],
  },
  resolve: { alias: { "server-only": path.resolve(__dirname, "tests/server-only.ts") } },
});
