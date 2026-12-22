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

describe("sendEmail: without RESEND_API_KEY", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnv.env.RESEND_API_KEY = "";
  });

  it("reports and logs a failure instead of a sent email", async () => {
    const MockTemplate = () => null;
    const result = await sendEmail({
      to: "sarah@example.com",
      subject: "Test email",
      react: MockTemplate as never,
    });

    expect(result).toEqual({
      data: null,
      error: { code: "EMAIL_004", message: "Email could not be sent. Please try again." },
    });
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "email",
      expect.stringContaining("RESEND_API_KEY"),
      { subject: "Test email" },
      { alert: true },
    );
    expect(mockLogIntegration).not.toHaveBeenCalled();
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
