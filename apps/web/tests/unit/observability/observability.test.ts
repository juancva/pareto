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
    captureExceptionImmediate: mockCaptureExceptionServer,
    captureImmediate: mockCaptureServer,
    identifyImmediate: mockIdentifyServer,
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

describe("when observability is disabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsObservabilityEnabled.mockReturnValue(false);
  });

  it("reportError does not call any PostHog method", async () => {
    reportError(new Error("silent error"));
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

    const sent = mockCaptureException.mock.calls[0]?.[0] as Error;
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
