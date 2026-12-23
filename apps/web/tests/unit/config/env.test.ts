// @vitest-environment node

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const REQUIRED = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  SUPABASE_SERVICE_ROLE_KEY: "service",
};

beforeEach(() => {
  vi.resetModules();
  for (const [name, value] of Object.entries(REQUIRED)) vi.stubEnv(name, value);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("starts with every required variable", async () => {
  await expect(import("@/lib/env")).resolves.toBeDefined();
});

it.each([undefined, ""])(
  "stops the build and the start when the service key is %j, and names it",
  async (value) => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", value);
    const printed = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(import("@/lib/env")).rejects.toThrow("Invalid environment variables");
    expect(JSON.stringify(printed.mock.calls)).toContain("SUPABASE_SERVICE_ROLE_KEY");
  },
);

it("does not ask a browser for the service key, and refuses to read it there", async () => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
  vi.stubGlobal("window", {});
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { env } = await import("@/lib/env");
  expect(env.NEXT_PUBLIC_SITE_URL).toBe(REQUIRED.NEXT_PUBLIC_SITE_URL);
  expect(() => env.SUPABASE_SERVICE_ROLE_KEY).toThrow(/server-side/);
});

it("lets the build see its server variables through Turborepo, which hides undeclared ones", () => {
  const turbo: { tasks: { build: { env?: string[]; passThroughEnv?: string[] } } } = JSON.parse(
    readFileSync(join(__dirname, "../../../../../turbo.json"), "utf8"),
  );
  const { env = [], passThroughEnv = [] } = turbo.tasks.build;
  expect(passThroughEnv).toContain("SUPABASE_SERVICE_ROLE_KEY");
  expect(env).toEqual(expect.arrayContaining(["POSTHOG_API_KEY", "POSTHOG_PROJECT_ID"]));
});
