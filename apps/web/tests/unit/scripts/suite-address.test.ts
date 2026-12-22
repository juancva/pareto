// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { suiteAddress } from "../../utils/suite-address";

beforeEach(() => {
  for (const flag of ["E2E", "SUPABASE_INTEGRATION", "SSR_SMOKE"]) vi.stubEnv(flag, "");
});
afterEach(() => vi.unstubAllEnvs());

it("gives a running suite the address of its environment", () => {
  vi.stubEnv("E2E", "1");
  vi.stubEnv("APP_URL", "http://localhost:3007");
  expect(suiteAddress("APP_URL")).toBe("http://localhost:3007");
});

it("stops a running suite that has no address, and names it", () => {
  vi.stubEnv("SUPABASE_INTEGRATION", "1");
  vi.stubEnv("SUPABASE_URL", undefined);
  expect(() => suiteAddress("SUPABASE_URL")).toThrow(/SUPABASE_URL is not set/);
});

it("lets a skipped suite load without addresses", () => {
  vi.stubEnv("SUPABASE_URL", undefined);
  expect(() => new URL(suiteAddress("SUPABASE_URL"))).not.toThrow();
});
