// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAuth, mockRequireActive, mockRequireAdmin, mockLogError } = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockRequireActive: vi.fn(),
  mockRequireAdmin: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAuthAction: mockRequireAuth,
  requireActiveUserAction: mockRequireActive,
  requireAdminAction: mockRequireAdmin,
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";

const FAKE_CTX = { user: { id: "u1" }, supabase: {} as never };

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAuth.mockResolvedValue(FAKE_CTX);
  mockRequireActive.mockResolvedValue({ ...FAKE_CTX, profile: { app_role: "standard" } });
  mockRequireAdmin.mockResolvedValue({ ...FAKE_CTX, profile: { app_role: "admin" } });
});

describe("withAction - guards", () => {
  it("uses auth guard by default", async () => {
    await withAction("test", {}, async () => "value");
    expect(mockRequireAuth).toHaveBeenCalled();
    expect(mockRequireActive).not.toHaveBeenCalled();
    expect(mockRequireAdmin).not.toHaveBeenCalled();
  });

  it("uses admin guard when guard=admin", async () => {
    await withAction("test", { guard: "admin" }, async () => "value");
    expect(mockRequireAdmin).toHaveBeenCalledExactlyOnceWith("test");
  });

  it("uses active guard when guard=active", async () => {
    await withAction("test", { guard: "active" }, async () => "value");
    expect(mockRequireActive).toHaveBeenCalled();
  });

  it("returns guard error without invoking fn", async () => {
    mockRequireAuth.mockResolvedValue(actionFail("auth_required"));
    const fn = vi.fn();
    const result = await withAction("test", {}, fn);
    expect(fn).not.toHaveBeenCalled();
    expect(result.error?.code).toBe("auth_required");
  });
});

describe("withAction - happy path", () => {
  it("returns actionOk wrapping fn result", async () => {
    const result = await withAction("test", {}, async () => ({ x: 1 }));
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ x: 1 });
  });
});

describe("withAction - error mapping", () => {
  it("maps Postgres 42501 to forbidden", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("permission denied"), { code: "42501" });
    });
    expect(result.error?.code).toBe("forbidden");
  });

  it("tells an expired token (PGRST301) apart from a missing permission", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("rls denied"), { code: "PGRST301" });
    });
    expect(result.error?.code).toBe("auth_required");
  });

  it("maps generic throw to unexpected and logs with namespace", async () => {
    const result = await withAction("test-name", {}, async () => {
      throw new Error("boom");
    });
    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledWith(
      "action.test-name",
      "boom",
      expect.objectContaining({ code: "unexpected", reference: result.error?.reference }),
      { alert: true },
    );
  });

  it("passes through ActionError returned from fn (no double wrap)", async () => {
    const result = await withAction("test", {}, async () => actionFail("invalid_input"));
    expect(result).toEqual({ data: null, error: { code: "invalid_input" } });
  });

  it("turns an edit of a stale version into a conflict", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("concurrent_modification: row updated by another session"), {
        code: "40001",
      });
    });
    expect(result.error?.code).toBe("conflict");
  });
});
