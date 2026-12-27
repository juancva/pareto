import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockIsObservabilityEnabled,
  mockCaptureException,
  mockPosthogClient,
  mockGetPostHogServer,
  mockCaptureExceptionServer,
} = vi.hoisted(() => {
  const mockCaptureException = vi.fn();
  const mockPosthogClient = {
    captureException: mockCaptureException,
  };

  const mockCaptureExceptionServer = vi.fn();
  const mockGetPostHogServer = vi.fn(() => ({
    captureExceptionImmediate: mockCaptureExceptionServer,
  }));

  return {
    mockIsObservabilityEnabled: vi.fn(),
    mockCaptureException,
    mockPosthogClient,
    mockGetPostHogServer,
    mockCaptureExceptionServer,
  };
});

import { setConsentStatus } from "@/lib/consent";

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

import { reportError } from "@/lib/observability";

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
});

describe("client-side when observability is enabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsObservabilityEnabled.mockReturnValue(true);
    setConsentStatus("granted");
  });

  it("does not send a browser error after consent is withdrawn", async () => {
    setConsentStatus("denied");
    await reportError(new Error("not shared"));
    expect(mockCaptureException).not.toHaveBeenCalled();
  });

  it("reportError calls client captureException with the error and context", async () => {
    const err = new Error("client error");
    await reportError(err, { page: "checkout" });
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
    await reportError(err);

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
    await expect(reportError(err)).resolves.toBeUndefined();
    expect(mockCaptureException).toHaveBeenCalledOnce();
  });
});
