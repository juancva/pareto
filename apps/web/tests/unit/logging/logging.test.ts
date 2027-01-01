// @vitest-environment node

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

import { logError, logAudit, requireAudit } from "@/lib/logging/index";

const logLine = vi.spyOn(console, "error");
const logged = () => logLine.mock.calls.map(([line]) => JSON.parse(line));

beforeEach(() => {
  vi.clearAllMocks();
  logLine.mockImplementation(() => undefined);
});

describe("logError", () => {
  const PRIVATE = { documentType: "terms_of_service", password: "leak" };
  const CLEAN = { documentType: "terms_of_service", password: "[REDACTED]" };

  it("writes one clean line and alerts a person with the same content", async () => {
    await logError("auth/callback", "Consent write failed for user@example.test", PRIVATE);

    const message = "Consent write failed for [REDACTED]";
    expect(logged()).toEqual([
      {
        level: "error",
        source: "auth/callback",
        message,
        timestamp: expect.any(String),
        context: CLEAN,
      },
    ]);
    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(new Error(message), {
      ...CLEAN,
      source: "auth/callback",
      $exception_fingerprint: `auth/callback: ${message}`,
    });
  });

  it("only writes the line of a failure that is expected", async () => {
    await logError("auth/callback", "Missing OAuth code", {}, { alert: false });
    expect(logged()).toMatchObject([{ message: "Missing OAuth code" }]);
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it("groups the alerts by the fingerprint of the caller, and caps them, but writes every line", async () => {
    for (let sent = 0; sent < 15; sent++) {
      await logError("next/action", `junk ${sent}`, {}, { fingerprint: "one-issue" });
    }
    expect(logged()).toHaveLength(15);
    expect(mockReportError.mock.calls.map(([, context]) => context.$exception_fingerprint)).toEqual(
      Array(10).fill("one-issue"),
    );
  });

  it("still tells a person when its context cannot be read", async () => {
    await logError("test/alert", "unreadable context", unreadable());
    expect(logged()).toMatchObject([{ message: "unreadable context" }]);
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});

function unreadable(): Record<string, unknown> {
  return Object.defineProperty({}, "bad", {
    get() {
      throw new Error("getter boom");
    },
    enumerable: true,
  });
}

describe("logAudit", () => {
  it("calls log_audit_event RPC with correct mapped params", async () => {
    await logAudit({
      actorId: "user-789",
      action: "user.profile_updated",
      entityType: "user",
      entityId: "user-789",
      beforeData: { first_name: "Old" },
      afterData: { first_name: "New" },
    });

    expect(mockRpc).toHaveBeenCalledWith("log_audit_event", {
      p_actor_id: "user-789",
      p_action: "user.profile_updated",
      p_entity_type: "user",
      p_entity_id: "user-789",
      p_before_data: { first_name: "Old" },
      p_after_data: { first_name: "New" },
    });
  });

  it("maps optional fields to null when omitted", async () => {
    await logAudit({ actorId: "user-789", action: "user.logged_in" });

    expect(mockRpc).toHaveBeenCalledWith(
      "log_audit_event",
      expect.objectContaining({
        p_entity_type: null,
        p_entity_id: null,
        p_before_data: null,
        p_after_data: null,
      }),
    );
  });
});

describe("requireAudit", () => {
  const row = {
    actorId: "admin-1",
    action: "user.email_changed_by_admin",
    afterData: { changed_fields: ["email"], old_access_removed: false },
  } as const;

  it("writes the same row as logAudit", async () => {
    await requireAudit(row);
    await logAudit(row);
    const [strict, usual] = mockRpc.mock.calls;
    expect(strict).toEqual(usual);
    expect(strict?.[1].p_after_data).toEqual(row.afterData);
  });

  it("throws when the database refuses the row", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "down", code: "42501" } });
    await expect(requireAudit(row)).rejects.toThrow("The audit row was not written: down");
  });
});

describe("logAudit — email fidelity (S4)", () => {
  it("removes the email by default", async () => {
    await logAudit({
      actorId: "admin-1",
      action: "user.email_changed",
      beforeData: { email: "juancamilo@example.test" },
      afterData: { email: "new@example.test" },
    });

    const call = mockRpc.mock.calls[0]?.[1];
    expect(call.p_before_data.email).toBe("[REDACTED]");
    expect(call.p_after_data.email).toBe("[REDACTED]");
  });
});

describe("an action that the Audit Log does not take", () => {
  it.each([
    ["the database refuses it", {}, { data: null, error: { message: "no route to db" } }],
    ["it cannot be read", unreadable(), { data: null, error: null }],
  ])("is reported without failing the work, when %s", async (_why, beforeData, answer) => {
    mockRpc.mockResolvedValueOnce(answer);
    await logAudit({ actorId: "user-1", action: "user.logged_out", beforeData });
    mockRpc.mockReset().mockResolvedValue({ data: null, error: null });
    expect(logged()).toMatchObject([{ source: "audit", context: { action: "user.logged_out" } }]);
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});

describe("work that nobody waits for", () => {
  async function expectKeptAliveUntil(finish: () => void) {
    const onDone = vi.fn();
    const keptAlive = Promise.all(mockAfter.mock.calls.map(([work]) => work)).then(onDone);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onDone).not.toHaveBeenCalled();
    finish();
    await keptAlive;
    expect(onDone).toHaveBeenCalledOnce();
  }

  it("keeps the server alive until the audit row is written", async () => {
    const row = Promise.withResolvers<{ error: null }>();
    mockRpc.mockReturnValueOnce(row.promise);
    void logAudit({ actorId: "u1", action: "user.logged_out" });
    await expectKeptAliveUntil(() => row.resolve({ error: null }));
  });

  it("keeps the server alive until the alert is delivered", async () => {
    const delivery = Promise.withResolvers<void>();
    mockReportError.mockReturnValueOnce(delivery.promise);
    void logError("stripe-webhook", "failed");
    await expectKeptAliveUntil(delivery.resolve);
  });

  it("still alerts outside a request, where after() throws", async () => {
    mockAfter.mockImplementationOnce(() => {
      throw new Error("`after` was called outside a request scope");
    });
    await logError("script", "message");
    expect(mockReportError).toHaveBeenCalledOnce();
  });
});
