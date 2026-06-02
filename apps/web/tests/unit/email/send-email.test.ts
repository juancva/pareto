/**
 * Unit tests for lib/email/index.ts (sendEmail utility).
 * Tests dev fallback, error shape, and integration logging.
 * Note: Resend is dynamically imported in the source, so we test behavior
 * rather than mock internals. Happy path with real Resend calls is an
 * integration test concern.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockLogError, mockLogIntegration, mockReportError } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  mockLogIntegration: vi.fn(),
  mockReportError: vi.fn(),
}));

vi.mock("server-only", () => ({}));

const mockEnv = vi.hoisted(() => ({
  env: {
    RESEND_API_KEY: "",
    RESEND_FROM_EMAIL: "Test <test@example.com>",
  },
}));
vi.mock("@/lib/env", () => mockEnv);

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logIntegration: mockLogIntegration,
}));

vi.mock("@/lib/observability", () => ({
  reportError: mockReportError,
}));

vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: {
      send: vi.fn().mockRejectedValue(new Error("Resend API unavailable")),
    },
  })),
}));

import { sendEmail } from "@/lib/email/index";

describe("sendEmail: dev fallback (no RESEND_API_KEY)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnv.env.RESEND_API_KEY = "";
  });

  it("does NOT call Resend when API key is empty", async () => {
    const MockTemplate = () => null;
    const result = await sendEmail({
      to: "dev@localhost.test",
      subject: "Test email",
      react: MockTemplate as never,
    });

    // Dev fallback returns success without calling Resend
    expect(result.data?.id).toMatch(/^dev_/);
    expect(result.error).toBeNull();
  });

  it("returns a dev_ prefixed id", async () => {
    const MockTemplate = () => null;
    const result = await sendEmail({
      to: "dev@localhost.test",
      subject: "Test email",
      react: MockTemplate as never,
    });

    expect(result.data?.id).toMatch(/^dev_\d+$/);
  });

  it("mirrors dev fallback to integration_logs so E2E suites can assert", async () => {
    const MockTemplate = () => null;
    await sendEmail({
      to: "dev@localhost.test",
      subject: "Test email",
      react: MockTemplate as never,
    });

    expect(mockLogIntegration).toHaveBeenCalledWith(
      expect.objectContaining({
        service: "resend-dev",
        direction: "outbound",
        statusCode: 200,
        requestSummary: expect.stringContaining("dev@localhost.test"),
        responseSummary: expect.stringMatching(/^id=dev_\d+$/),
      }),
    );
  });
});

describe("sendEmail: with RESEND_API_KEY set but Resend fails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnv.env.RESEND_API_KEY = "re_test_key_abc123";
  });

  it("catches errors and returns EMAIL_002 code (does not throw)", async () => {
    const MockTemplate = () => null;
    const result = await sendEmail({
      to: "sarah@example.com",
      subject: "Welcome",
      react: MockTemplate as never,
    });

    expect(result.error).toBeTruthy();
    expect(result.error?.code).toBe("EMAIL_002");
    expect(result.data).toBeNull();
  });

  it("calls logError when send fails", async () => {
    const MockTemplate = () => null;
    await sendEmail({
      to: "carlos@example.com",
      subject: "Password reset",
      react: MockTemplate as never,
    });

    expect(mockLogError).toHaveBeenCalled();
  });

  it("logs integration with statusCode 500 on failure", async () => {
    const MockTemplate = () => null;
    await sendEmail({
      to: "carlos@example.com",
      subject: "Password reset",
      react: MockTemplate as never,
    });

    expect(mockLogIntegration).toHaveBeenCalledWith(
      expect.objectContaining({ service: "resend", statusCode: 500 }),
    );
  });
});

describe("sendEmail: return shape contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnv.env.RESEND_API_KEY = "";
  });

  it("always returns { data, error } shape on success", async () => {
    const MockTemplate = () => null;
    const result = await sendEmail({
      to: "test@example.com",
      subject: "Test",
      react: MockTemplate as never,
    });

    expect(result).toHaveProperty("data");
    expect(result).toHaveProperty("error");
    expect(result.data).not.toBeNull();
    expect(result.error).toBeNull();
  });

  it("always returns { data, error } shape on error", async () => {
    mockEnv.env.RESEND_API_KEY = "re_test_key";
    const MockTemplate = () => null;
    const result = await sendEmail({
      to: "test@example.com",
      subject: "Test",
      react: MockTemplate as never,
    });

    expect(result).toHaveProperty("data");
    expect(result).toHaveProperty("error");
  });
});
