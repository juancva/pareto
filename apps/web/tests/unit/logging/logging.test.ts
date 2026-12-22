import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockReportError, mockAfter } = vi.hoisted(() => ({
  mockAfter: vi.fn(),
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  mockReportError: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    rpc: mockRpc,
  })),
}));

vi.mock("next/server", () => ({ after: mockAfter }));

vi.mock("@/lib/observability", () => ({
  reportError: mockReportError,
}));

import {
  logError,
  logWarn,
  logInfo,
  logDebug,
  logAudit,
  logAnalytics,
  logIntegration,
} from "@/lib/logging/index";

describe("logError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_event RPC with level=error and correct params", async () => {
    await logError("auth/login", "Invalid credentials attempt", { attempt: 3 });

    expect(mockRpc).toHaveBeenCalledWith("log_event", {
      p_level: "error",
      p_source: "auth/login",
      p_message: "Invalid credentials attempt",
      p_context: { attempt: 3 },
    });
  });

  it("defaults p_context to empty object when context is omitted", async () => {
    await logError("api/checkout", "Payment failed");

    expect(mockRpc).toHaveBeenCalledWith(
      "log_event",
      expect.objectContaining({
        p_context: {},
      }),
    );
  });

  it("does NOT throw when the RPC call fails (silent swallow)", async () => {
    mockRpc.mockRejectedValueOnce(new Error("DB connection lost"));

    await expect(logError("system", "Crash")).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });

  it("reports a RESOLVED { error } through the same fallback as a thrown one", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "permission denied for function log_event", code: "42501" },
    });

    await expect(logError("system", "Crash")).resolves.toBeUndefined();

    expect(mockRpc).toHaveBeenCalledOnce();
    expect(mockReportError).toHaveBeenCalledOnce();
    const [err, context] = mockReportError.mock.calls[0] ?? [];
    expect((err as Error).message).toBe("RPC log_event failed");
    expect((err as Error).cause).toMatchObject({ code: "42501" });
    expect(context).toEqual({ fnName: "log_event" });
  });
});

describe("logError — alertable escalation ({ alert: true })", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("pages PostHog with the SAME sanitized payload that goes to system_logs", async () => {
    await logError(
      "auth/callback",
      "Consent write failed for user@example.com",
      { documentType: "terms_of_service", password: "leak" },
      { alert: true },
    );

    expect(mockRpc).toHaveBeenCalledWith("log_event", {
      p_level: "error",
      p_source: "auth/callback",
      p_message: "Consent write failed for [REDACTED]",
      p_context: { documentType: "terms_of_service", password: "[REDACTED]" },
    });
    expect(mockReportError).toHaveBeenCalledOnce();
    const [err, context] = mockReportError.mock.calls[0] ?? [];
    expect((err as Error).message).toBe("Consent write failed for [REDACTED]");
    expect(context).toEqual({
      source: "auth/callback",
      documentType: "terms_of_service",
      password: "[REDACTED]",
    });
  });

  it("does NOT page PostHog when alert is omitted and the RPC succeeds", async () => {
    await logError("auth/callback", "Routine error", {});
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it("pages exactly ONCE when alert: true AND the logging RPC fails (no double page)", async () => {
    mockRpc.mockRejectedValueOnce(new Error("DB connection lost"));

    await expect(logError("system", "Crash", {}, { alert: true })).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });

  it("pages exactly ONCE when alert: true AND the RPC resolves with { error }", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "denied", code: "42501" } });

    await expect(logError("system", "Crash", {}, { alert: true })).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
    expect((mockReportError.mock.calls[0]?.[0] as Error).message).toBe("Crash");
  });

  it("still pages once via fallback when the sanitizer throws before the alert page", async () => {
    const badContext: Record<string, unknown> = {};
    Object.defineProperty(badContext, "bad", {
      get() {
        throw new Error("getter boom");
      },
      enumerable: true,
    });

    await expect(
      logError("test/alert", "message", badContext, { alert: true }),
    ).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});

describe("logWarn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_event RPC with level=warn", async () => {
    await logWarn("payments/webhook", "Retry threshold approaching");

    expect(mockRpc).toHaveBeenCalledWith(
      "log_event",
      expect.objectContaining({
        p_level: "warn",
        p_source: "payments/webhook",
      }),
    );
  });
});

describe("logInfo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_event RPC with level=info and passes context", async () => {
    await logInfo("onboarding", "User completed step 2", { step: 2, userId: "user-abc" });

    expect(mockRpc).toHaveBeenCalledWith("log_event", {
      p_level: "info",
      p_source: "onboarding",
      p_message: "User completed step 2",
      p_context: { step: 2, userId: "user-abc" },
    });
  });
});

describe("logDebug", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_event RPC with level=debug", async () => {
    await logDebug("cache", "Cache miss for key");

    expect(mockRpc).toHaveBeenCalledWith(
      "log_event",
      expect.objectContaining({
        p_level: "debug",
      }),
    );
  });
});

describe("logAudit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_audit_event RPC with correct mapped params", async () => {
    await logAudit({
      userId: "user-789",
      action: "profile.update",
      entityType: "profile",
      entityId: "user-789",
      beforeData: { first_name: "Old" },
      afterData: { first_name: "New" },
      ipAddress: "192.168.1.1",
    });

    expect(mockRpc).toHaveBeenCalledWith("log_audit_event", {
      p_user_id: "user-789",
      p_action: "profile.update",
      p_entity_type: "profile",
      p_entity_id: "user-789",
      p_before_data: { first_name: "Old" },
      p_after_data: { first_name: "New" },
      p_ip_address: "192.168.1.1",
    });
  });

  it("maps optional fields to null when omitted", async () => {
    await logAudit({ userId: "user-789", action: "session.start" });

    expect(mockRpc).toHaveBeenCalledWith(
      "log_audit_event",
      expect.objectContaining({
        p_entity_type: null,
        p_entity_id: null,
        p_before_data: null,
        p_after_data: null,
        p_ip_address: null,
      }),
    );
  });

  it("does NOT throw when RPC fails (silent swallow)", async () => {
    mockRpc.mockRejectedValueOnce(new Error("Network error"));

    await expect(logAudit({ userId: "user-789", action: "data.delete" })).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});

describe("logAnalytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_analytics_event RPC with correct mapped params", async () => {
    await logAnalytics({
      userId: "user-123",
      eventName: "feature_used",
      properties: { feature: "export" },
      sessionId: "sess-abc",
    });

    expect(mockRpc).toHaveBeenCalledWith("log_analytics_event", {
      p_user_id: "user-123",
      p_event_name: "feature_used",
      p_properties: { feature: "export" },
      p_session_id: "sess-abc",
    });
  });

  it("maps optional fields to null when omitted", async () => {
    await logAnalytics({ eventName: "page_viewed" });

    expect(mockRpc).toHaveBeenCalledWith(
      "log_analytics_event",
      expect.objectContaining({
        p_user_id: null,
        p_properties: null,
        p_session_id: null,
      }),
    );
  });
});

describe("logIntegration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls log_integration_event RPC with correct mapped params (scrubs email from requestSummary)", async () => {
    await logIntegration({
      service: "resend",
      direction: "outbound",
      statusCode: 200,
      requestSummary: "Send email to user@example.com: Welcome",
      responseSummary: "id=msg-123",
      durationMs: 340,
    });

    expect(mockRpc).toHaveBeenCalledWith("log_integration_event", {
      p_service: "resend",
      p_direction: "outbound",
      p_status_code: 200,
      p_request_summary: "Send email to [REDACTED]: Welcome",
      p_response_summary: "id=msg-123",
      p_duration_ms: 340,
    });
  });

  it("maps optional fields to null when omitted", async () => {
    await logIntegration({ service: "resend", direction: "inbound" });

    expect(mockRpc).toHaveBeenCalledWith(
      "log_integration_event",
      expect.objectContaining({
        p_status_code: null,
        p_request_summary: null,
        p_response_summary: null,
        p_duration_ms: null,
      }),
    );
  });

  it("does NOT throw when RPC fails (silent swallow)", async () => {
    mockRpc.mockRejectedValueOnce(new Error("Timeout"));

    await expect(
      logIntegration({ service: "stripe", direction: "outbound" }),
    ).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});

describe("logAudit — email fidelity (S4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("masks email by default (jua***@example.com)", async () => {
    await logAudit({
      userId: "admin-1",
      action: "user.email_changed",
      beforeData: { email: "juancamilo@example.com" },
      afterData: { email: "new@example.com" },
    });

    const call = mockRpc.mock.calls[0]?.[1];
    expect(call.p_before_data.email).toMatch(/^\w{1,3}\*{3}@/);
    expect(call.p_after_data.email).toMatch(/^\w{1,3}\*{3}@/);
  });

  it("preserves full email when unsafeAuditFullEmail=true", async () => {
    await logAudit({
      userId: "admin-1",
      action: "user.email_changed",
      beforeData: { email: "juancamilo@example.com" },
      afterData: { email: "new@example.com" },
      unsafeAuditFullEmail: true,
    });

    const call = mockRpc.mock.calls[0]?.[1];
    expect(call.p_before_data.email).toBe("juancamilo@example.com");
    expect(call.p_after_data.email).toBe("new@example.com");
  });

  it("still redacts token alongside email when unsafeAuditFullEmail=true", async () => {
    await logAudit({
      userId: "admin-1",
      action: "user.email_changed",
      beforeData: { email: "juancamilo@example.com", access_token: "secret-value" },
      afterData: { email: "new@example.com" },
      unsafeAuditFullEmail: true,
    });

    const call = mockRpc.mock.calls[0]?.[1];
    expect(call.p_before_data.email).toBe("juancamilo@example.com");
    expect(call.p_before_data.access_token).toBe("[REDACTED]");
  });
});

describe("swallow boundary — throwing-getter payload (C2 regression guard)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does NOT reject when logError context has a throwing getter", async () => {
    const badContext: Record<string, unknown> = {};
    Object.defineProperty(badContext, "bad", {
      get() {
        throw new Error("getter boom");
      },
      enumerable: true,
    });

    await expect(logError("test/swallow", "message", badContext)).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });

  it("does NOT reject when logAudit beforeData has a throwing getter", async () => {
    const badData: Record<string, unknown> = {};
    Object.defineProperty(badData, "bad", {
      get() {
        throw new Error("getter boom");
      },
      enumerable: true,
    });

    await expect(
      logAudit({ userId: "user-1", action: "test.action", beforeData: badData }),
    ).resolves.toBeUndefined();
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});

describe("a write that nobody waits for", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["logError", () => logError("source", "message")],
    ["logError with alert", () => logError("source", "message", {}, { alert: true })],
    ["logAudit", () => logAudit({ userId: "u1", action: "logout" })],
    ["logAnalytics", () => logAnalytics({ eventName: "page_viewed" })],
    ["logIntegration", () => logIntegration({ service: "resend", direction: "outbound" })],
  ])("%s keeps the server alive until its row is written", async (_name, write) => {
    let finishWrite!: (result: { error: null }) => void;
    mockRpc.mockReturnValueOnce(new Promise((resolve) => (finishWrite = resolve)));

    void write();

    expect(mockAfter).toHaveBeenCalledOnce();
    const onWritten = vi.fn();
    const keptAlive = (mockAfter.mock.calls[0]![0] as Promise<void>).then(onWritten);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onWritten).not.toHaveBeenCalled();

    finishWrite({ error: null });
    await keptAlive;
    expect(onWritten).toHaveBeenCalledOnce();
  });

  it.each([
    ["the alert of a logged error", { alert: true }, { error: null }],
    ["the report of a write that failed", {}, { error: { message: "down" } }],
  ])("keeps the server alive until %s is delivered", async (_case, opts, rpcResult) => {
    let finishDelivery!: () => void;
    mockRpc.mockResolvedValueOnce(rpcResult);
    mockReportError.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishDelivery = resolve;
      }),
    );

    void logError("stripe-webhook", "failed", {}, opts);

    const onDone = vi.fn();
    const keptAlive = (mockAfter.mock.calls[0]![0] as Promise<void>).then(onDone);
    await vi.waitFor(() => expect(mockReportError).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onDone).not.toHaveBeenCalled();

    finishDelivery();
    await keptAlive;
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("still writes outside a request, where after() throws", async () => {
    mockAfter.mockImplementationOnce(() => {
      throw new Error("`after` was called outside a request scope");
    });

    await logError("script", "message");

    expect(mockRpc).toHaveBeenCalledOnce();
    expect(mockReportError).not.toHaveBeenCalled();
  });
});
