/**
 * Unit tests for lib/observability/index.ts
 * P1 — observability gates are on every error path; a silently-disabled gate
 * means production errors are never reported.
 *
 * All functions gate on isObservabilityEnabled(). When disabled, no PostHog
 * calls occur. When enabled, the correct client/server module is invoked.
 * resetUser() is client-only (never calls server PostHog).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockIsObservabilityEnabled,
  mockCaptureException,
  mockCapture,
  mockIdentify,
  mockReset,
  mockPosthogClient,
  mockGetPostHogServer,
  mockCaptureExceptionServer,
  mockCaptureServer,
  mockIdentifyServer,
} = vi.hoisted(() => {
  const mockCaptureException = vi.fn();
  const mockCapture = vi.fn();
  const mockIdentify = vi.fn();
  const mockReset = vi.fn();
  const mockPosthogClient = {
    captureException: mockCaptureException,
    capture: mockCapture,
    identify: mockIdentify,
    reset: mockReset,
  };

  const mockCaptureExceptionServer = vi.fn();
  const mockCaptureServer = vi.fn();
  const mockIdentifyServer = vi.fn();
  const mockGetPostHogServer = vi.fn(() => ({
    captureException: mockCaptureExceptionServer,
    capture: mockCaptureServer,
    identify: mockIdentifyServer,
  }));

  return {
    mockIsObservabilityEnabled: vi.fn(),
    mockCaptureException,
    mockCapture,
    mockIdentify,
    mockReset,
    mockPosthogClient,
    mockGetPostHogServer,
    mockCaptureExceptionServer,
    mockCaptureServer,
    mockIdentifyServer,
  };
});

vi.mock("./environment", () => ({
  isObservabilityEnabled: mockIsObservabilityEnabled,
}));

vi.mock("@/lib/observability/environment", () => ({
  isObservabilityEnabled: mockIsObservabilityEnabled,
}));

vi.mock("posthog-js", () => ({
  default: mockPosthogClient,
}));

vi.mock("@/lib/observability/posthog-server", () => ({
  getPostHogServer: mockGetPostHogServer,
}));

import { reportError, trackEvent, identifyUser, resetUser } from "@/lib/observability";

// ─── Gate behavior (disabled) ─────────────────────────────────────────────────

describe("when observability is disabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsObservabilityEnabled.mockReturnValue(false);
  });

  it("reportError does not call any PostHog method", async () => {
    reportError(new Error("silent error"));
    // dynamic imports are async; flush microtasks
    await new Promise((r) => setTimeout(r, 0));
    expect(mockCaptureException).not.toHaveBeenCalled();
    expect(mockCaptureExceptionServer).not.toHaveBeenCalled();
  });

  it("trackEvent does not call any PostHog method", async () => {
    trackEvent("test_event", { page: "home" });
    await new Promise((r) => setTimeout(r, 0));
    expect(mockCapture).not.toHaveBeenCalled();
    expect(mockCaptureServer).not.toHaveBeenCalled();
  });

  it("identifyUser does not call any PostHog method", async () => {
    identifyUser("user-abc");
    await new Promise((r) => setTimeout(r, 0));
    expect(mockIdentify).not.toHaveBeenCalled();
    expect(mockIdentifyServer).not.toHaveBeenCalled();
  });

  it("resetUser does not call any PostHog method", async () => {
    resetUser();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReset).not.toHaveBeenCalled();
  });
});

// ─── Client-side behavior (enabled) ──────────────────────────────────────────
// Tests run in jsdom — window is defined, so isServer=false at module load time.
// All observability functions take the client path in this environment.

describe("client-side when observability is enabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsObservabilityEnabled.mockReturnValue(true);
  });

  it("reportError calls client captureException with the error and context", async () => {
    const err = new Error("client error");
    reportError(err, { page: "checkout" });
    await new Promise((r) => setTimeout(r, 10));
    expect(mockCaptureException).toHaveBeenCalledWith(
      err,
      expect.objectContaining({ page: "checkout" }),
    );
  });

  it("reportError scrubs the error message, stack and cause chain (PostHog serializes all three)", async () => {
    const cause = {
      code: "22P02",
      message: "invalid input: jane@example.com",
      details: "row jane@example.com",
    };
    const err = new Error("failed for jane@example.com", { cause });
    err.name = "AppError";
    reportError(err);
    await new Promise((r) => setTimeout(r, 10));

    const sent = mockCaptureException.mock.calls[0][0] as Error;
    expect(sent).toBeInstanceOf(Error);
    expect(sent.name).toBe("AppError");
    expect(sent.message).toBe("failed for [redacted]");
    expect(sent.stack).toContain("observability.test");
    expect(sent.stack).not.toContain("jane@example.com");
    expect(sent.cause).toEqual({
      code: "22P02",
      message: "invalid input: [redacted]",
      details: "row [redacted]",
    });
    // The caller's error is not mutated.
    expect(err.message).toBe("failed for jane@example.com");
  });

  it("reportError survives a self-referencing cause", async () => {
    const err = new Error("loop");
    err.cause = err;
    expect(() => reportError(err)).not.toThrow();
    await new Promise((r) => setTimeout(r, 10));
    expect(mockCaptureException).toHaveBeenCalledOnce();
  });

  it("trackEvent calls client capture with event name and properties", async () => {
    trackEvent("button_clicked", { buttonId: "cta-primary" });
    await new Promise((r) => setTimeout(r, 10));
    expect(mockCapture).toHaveBeenCalledWith("button_clicked", { buttonId: "cta-primary" });
  });

  it("identifyUser calls client identify with userId and traits", async () => {
    identifyUser("user-xyz", { plan: "pro" });
    await new Promise((r) => setTimeout(r, 10));
    expect(mockIdentify).toHaveBeenCalledWith("user-xyz", { plan: "pro" });
  });

  it("resetUser calls client reset", async () => {
    resetUser();
    await new Promise((r) => setTimeout(r, 10));
    expect(mockReset).toHaveBeenCalled();
  });
});

// Note: resetUser's server-side guard (isServer) is evaluated at module load time.
// In jsdom test environment window is always defined, so server-side behavior cannot
// be tested by toggling window post-import. The gate is covered by the disabled-gate tests.
