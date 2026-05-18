/**
 * Unit tests for recordConsent() and logAuthEvent() server actions.
 * P0 — consent recording is a legal obligation; auth event logging feeds audit trails.
 *
 * Server Actions use "use server" and depend on next/headers, supabase server client,
 * and logging helpers. All are mocked at the module boundary with vi.hoisted.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockGetUser, mockHeaders, mockLogError, mockLogAudit, mockLogAnalytics } =
  vi.hoisted(() => ({
    mockRpc: vi.fn(),
    mockGetUser: vi.fn(),
    mockHeaders: vi.fn(),
    mockLogError: vi.fn(),
    mockLogAudit: vi.fn(),
    mockLogAnalytics: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    rpc: mockRpc,
    auth: { getUser: mockGetUser },
  }),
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

// Minimal headers helper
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
  });

  it("returns ActionSuccess when RPC succeeds", async () => {
    const result = await recordConsent("terms_of_service", "v2.0");
    expect(result).toEqual({ data: null, error: null });
  });

  it("calls the record_consent RPC with correct params", async () => {
    await recordConsent("privacy_policy", "v1.3");

    expect(mockRpc).toHaveBeenCalledWith("record_consent", {
      p_document_type: "privacy_policy",
      p_document_version: "v1.3",
      p_ip_address: "203.0.113.42",
      p_user_agent: "Mozilla/5.0 (test)",
    });
  });

  it("extracts the first IP from x-forwarded-for (handles multiple IPs)", async () => {
    mockHeaders.mockResolvedValue(
      makeHeaders({
        "x-forwarded-for": "10.0.0.1, 203.0.113.42, 172.16.0.1",
      }),
    );

    await recordConsent("terms_of_service", "v2.0");

    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent",
      expect.objectContaining({ p_ip_address: "10.0.0.1" }),
    );
  });

  it("falls back to x-real-ip when x-forwarded-for is absent", async () => {
    mockHeaders.mockResolvedValue(
      makeHeaders({
        "x-real-ip": "198.51.100.5",
      }),
    );

    await recordConsent("terms_of_service", "v2.0");

    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent",
      expect.objectContaining({ p_ip_address: "198.51.100.5" }),
    );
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
      undefined,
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
    await logAuthEvent("password_changed");

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-abc-123", action: "password_changed" }),
    );
    expect(mockLogAnalytics).not.toHaveBeenCalled();
  });

  it("calls both logAudit and logAnalytics for login event", async () => {
    await logAuthEvent("login");

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-abc-123", action: "login" }),
    );
    expect(mockLogAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: "login", userId: "user-abc-123" }),
    );
  });

  it("calls both logAudit and logAnalytics for signup event", async () => {
    await logAuthEvent("signup");

    expect(mockLogAudit).toHaveBeenCalled();
    expect(mockLogAnalytics).toHaveBeenCalledWith(expect.objectContaining({ eventName: "signup" }));
  });

  it("does not call logAudit when user is unauthenticated (pre-auth events)", async () => {
    // password_reset_requested fires before the user logs in
    mockGetUser.mockResolvedValue({ data: { user: null } });

    await logAuthEvent("password_reset_requested");

    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("calls logAnalytics with undefined userId when unauthenticated + analytics event", async () => {
    // Unlikely scenario but tested for completeness
    mockGetUser.mockResolvedValue({ data: { user: null } });

    await logAuthEvent("login");

    expect(mockLogAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: "login", userId: undefined }),
    );
  });

  it("swallows errors and calls logError when supabase throws", async () => {
    mockGetUser.mockRejectedValue(new Error("Supabase unavailable"));

    // Must not throw
    await expect(logAuthEvent("login")).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledWith(
      "logAuthEvent",
      "Supabase unavailable",
      expect.anything(),
    );
  });

  it("rejects unknown event-type strings without writing audit rows (P2 security)", async () => {
    // TypeScript types are not enforced at the Server Action HTTP boundary.
    // Zod validation must reject arbitrary strings before they pollute audit_logs.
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
