/**
 * Unit tests for lib/observability/environment.ts.
 * Verifies getEnvironment() detection logic and isObservabilityEnabled() gating.
 * P2: observability utility.
 *
 * Note: Tests run in jsdom environment where window.location.hostname is "localhost".
 * getEnvironment() enters the client-side branch and returns "development".
 * Server-side VERCEL_ENV/NODE_ENV branches are only reached when window is undefined.
 */

import { describe, it, expect, vi, afterEach } from "vitest";

// Use vi.hoisted so the mock object is available when vi.mock factory is hoisted
const { mockEnv } = vi.hoisted(() => ({
  mockEnv: { NEXT_PUBLIC_OBSERVABILITY_ENABLED: undefined as boolean | undefined },
}));

vi.mock("@/lib/env", () => ({ env: mockEnv }));

import { getEnvironment, isObservabilityEnabled } from "@/lib/observability/environment";

afterEach(() => {
  mockEnv.NEXT_PUBLIC_OBSERVABILITY_ENABLED = undefined;
});

describe("getEnvironment (jsdom client context — hostname is localhost)", () => {
  it("returns 'development' when hostname is localhost", () => {
    // jsdom sets window.location.hostname to "localhost" by default
    expect(getEnvironment()).toBe("development");
  });

  it("returns 'development' when hostname is 127.0.0.1", () => {
    Object.defineProperty(window, "location", {
      value: { hostname: "127.0.0.1" },
      writable: true,
      configurable: true,
    });
    expect(getEnvironment()).toBe("development");
    // Restore
    Object.defineProperty(window, "location", {
      value: { hostname: "localhost" },
      writable: true,
      configurable: true,
    });
  });

  it("returns a valid ObsEnvironment type", () => {
    const result = getEnvironment();
    expect(["development", "preview", "production"]).toContain(result);
  });
});

describe("isObservabilityEnabled", () => {
  it("returns false in development when opt-in env var is undefined", () => {
    mockEnv.NEXT_PUBLIC_OBSERVABILITY_ENABLED = undefined;
    expect(isObservabilityEnabled()).toBe(false);
  });

  it("returns true in development when opt-in env var is explicitly true", () => {
    mockEnv.NEXT_PUBLIC_OBSERVABILITY_ENABLED = true;
    expect(isObservabilityEnabled()).toBe(true);
  });

  it("returns false in development when opt-in env var is false", () => {
    mockEnv.NEXT_PUBLIC_OBSERVABILITY_ENABLED = false;
    expect(isObservabilityEnabled()).toBe(false);
  });
});
