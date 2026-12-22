import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockRpc,
  mockUserRpc,
  mockGetUser,
  mockHeaders,
  mockLogError,
  mockLogAudit,
  mockLogAnalytics,
} = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockUserRpc: vi.fn(),
  mockGetUser: vi.fn(),
  mockHeaders: vi.fn(),
  mockLogError: vi.fn(),
  mockLogAudit: vi.fn(),
  mockLogAnalytics: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    rpc: mockUserRpc,
    auth: { getUser: mockGetUser },
  }),
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_TERMS_VERSION: "v2.0", NEXT_PUBLIC_PRIVACY_VERSION: "v1.3" },
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAudit: mockLogAudit,
  logAnalytics: mockLogAnalytics,
}));

import { recordConsent, logAuthEvent } from "@/lib/auth/server-actions";

function makeHeaders(overrides: Record<string, string> = {}) {
  return {
    get: (key: string) => overrides[key.toLowerCase()] ?? null,
  };
}

describe("recordConsent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123" } },
      error: null,
    });
    mockHeaders.mockResolvedValue(
      makeHeaders({
        "x-forwarded-for": "203.0.113.42",
        "user-agent": "Mozilla/5.0 (test)",
      }),
    );
    mockRpc.mockResolvedValue({ error: null });
    mockUserRpc.mockResolvedValue({ data: { is_active: true }, error: null });
  });

  it("returns ActionSuccess when RPC succeeds", async () => {
    const result = await recordConsent("terms_of_service", "v2.0");
    expect(result).toEqual({ data: null, error: null });
  });

  it("refuses a version the app never published", async () => {
    const result = await recordConsent("terms_of_service", "v9.9");
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refuses a deactivated user", async () => {
    mockUserRpc.mockResolvedValue({ data: { is_active: false }, error: null });
    const result = await recordConsent("terms_of_service", "v2.0");
    expect(result.error?.code).toBe("deactivated");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("records it as the trusted server, for the signed-in user", async () => {
    await recordConsent("privacy_policy", "v1.3");

    expect(mockRpc).toHaveBeenCalledWith("record_consent", {
      p_user_id: "user-123",
      p_document_type: "privacy_policy",
      p_document_version: "v1.3",
      p_ip_address: "203.0.113.42",
      p_user_agent: "Mozilla/5.0 (test)",
    });
  });

  it("passes undefined for ip_address when no IP headers are present", async () => {
    mockHeaders.mockResolvedValue(makeHeaders({}));

    await recordConsent("terms_of_service", "v2.0");

    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent",
      expect.objectContaining({ p_ip_address: undefined }),
    );
  });

  it("returns ActionError when RPC returns an error (mapped by withAction)", async () => {
    mockRpc.mockResolvedValue({ error: { message: "RLS policy violation" } });

    const result = await recordConsent("terms_of_service", "v2.0");

    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledWith(
      "action.auth.record_consent",
      "RLS policy violation",
      expect.objectContaining({ reference: result.error?.reference }),
    );
  });

  it("returns ActionError when an exception is thrown (network error, etc.)", async () => {
    mockRpc.mockRejectedValue(new Error("Network timeout"));

    const result = await recordConsent("terms_of_service", "v2.0");

    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalled();
  });

  it("truncates user-agent to 512 characters", async () => {
    const longUserAgent = "A".repeat(600);
    mockHeaders.mockResolvedValue(makeHeaders({ "user-agent": longUserAgent }));

    await recordConsent("terms_of_service", "v2.0");

    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent",
      expect.objectContaining({ p_user_agent: "A".repeat(512) }),
    );
  });
});

describe("logAuthEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-abc-123" } } });
  });

  it("calls logAudit with the user id and event type for a non-analytics event", async () => {
    await logAuthEvent("password_update_failed");

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-abc-123", action: "password_update_failed" }),
    );
    expect(mockLogAnalytics).not.toHaveBeenCalled();
  });

  it.each(["login", "password_changed", "password_reset_completed", "email_changed"])(
    "refuses %s from the browser, because the database records it",
    async (event) => {
      await logAuthEvent(event);

      expect(mockLogAudit).not.toHaveBeenCalled();
      expect(mockLogAnalytics).not.toHaveBeenCalled();
      expect(mockLogError).toHaveBeenCalledWith(
        "logAuthEvent",
        "invalid_input",
        expect.any(Object),
      );
    },
  );

  it("calls both logAudit and logAnalytics for signup event", async () => {
    await logAuthEvent("signup");

    expect(mockLogAudit).toHaveBeenCalled();
    expect(mockLogAnalytics).toHaveBeenCalledWith(expect.objectContaining({ eventName: "signup" }));
  });

  it("does not call logAudit when user is unauthenticated (pre-auth events)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });

    await logAuthEvent("password_reset_requested");

    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("calls logAnalytics with undefined userId when unauthenticated + analytics event", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });

    await logAuthEvent("signup");

    expect(mockLogAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: "signup", userId: undefined }),
    );
  });

  it("swallows errors and calls logError when supabase throws", async () => {
    mockGetUser.mockRejectedValue(new Error("Supabase unavailable"));

    await expect(logAuthEvent("signup")).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledWith(
      "logAuthEvent",
      "Supabase unavailable",
      expect.anything(),
    );
  });

  it("rejects unknown event-type strings without writing audit rows (P2 security)", async () => {
    await expect(
      logAuthEvent("user.evil_op" as unknown as Parameters<typeof logAuthEvent>[0]),
    ).resolves.toBeUndefined();

    expect(mockLogAudit).not.toHaveBeenCalled();
    expect(mockLogAnalytics).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledWith("logAuthEvent", "invalid_input", expect.any(Object));
  });

  it("rejects non-string input without writing audit rows", async () => {
    await expect(
      logAuthEvent(123 as unknown as Parameters<typeof logAuthEvent>[0]),
    ).resolves.toBeUndefined();
    await expect(
      logAuthEvent(null as unknown as Parameters<typeof logAuthEvent>[0]),
    ).resolves.toBeUndefined();

    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});
