import { afterEach, expect, it, vi } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

afterEach(() => vi.unstubAllEnvs());

it.each(["E2E", "SUPABASE_INTEGRATION"] as const)("refuses to skip %s silently in CI", (flag) => {
  vi.stubEnv("CI", "true");
  vi.stubEnv(flag, undefined);
  expect(() => requireSuiteEnv(flag)).toThrow(flag);
  vi.stubEnv(flag, "0");
  expect(() => requireSuiteEnv(flag)).toThrow(flag);
  vi.stubEnv(flag, "1");
  expect(requireSuiteEnv(flag)).toBe(true);
});

it("allows an unselected local suite to skip", () => {
  vi.stubEnv("CI", undefined);
  vi.stubEnv("E2E", undefined);
  expect(requireSuiteEnv("E2E")).toBe(false);
});
