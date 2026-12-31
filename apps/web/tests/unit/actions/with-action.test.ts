// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockLogError } = vi.hoisted(() => ({ mockLogError: vi.fn() }));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

import { withAction } from "@/lib/actions/with-action";
import { actionFail, type ActionError } from "@/lib/actions/types";
import type { ActiveUserContext } from "@/lib/auth/action-guards";

const CONTEXT = { supabase: {} as never, profile: {} as never };
const guard = vi.fn<(attemptedAction: string) => Promise<ActiveUserContext | ActionError>>();

beforeEach(() => {
  vi.clearAllMocks();
  guard.mockResolvedValue(CONTEXT);
});

describe("withAction - guard", () => {
  it("tells the guard which action was attempted and passes on its context", async () => {
    const fn = vi.fn();
    await withAction("test", guard, fn);
    expect(guard).toHaveBeenCalledExactlyOnceWith("test");
    expect(fn).toHaveBeenCalledExactlyOnceWith(CONTEXT);
  });

  it("returns guard error without invoking fn", async () => {
    guard.mockResolvedValue(actionFail("auth_required"));
    const fn = vi.fn();
    const result = await withAction("test", guard, fn);
    expect(fn).not.toHaveBeenCalled();
    expect(result.error?.code).toBe("auth_required");
  });
});

describe("withAction - happy path", () => {
  it("returns actionOk wrapping fn result", async () => {
    const result = await withAction("test", guard, async () => ({ x: 1 }));
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ x: 1 });
  });
});

describe("withAction - error mapping", () => {
  it("maps Postgres 42501 to forbidden", async () => {
    const result = await withAction("test", guard, async () => {
      throw Object.assign(new Error("permission denied"), { code: "42501" });
    });
    expect(result.error?.code).toBe("forbidden");
  });

  it("tells an expired token (PGRST301) apart from a missing permission", async () => {
    const result = await withAction("test", guard, async () => {
      throw Object.assign(new Error("rls denied"), { code: "PGRST301" });
    });
    expect(result.error?.code).toBe("auth_required");
  });

  it("maps generic throw to unexpected and logs with namespace", async () => {
    const result = await withAction("test-name", guard, async () => {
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
    const result = await withAction("test", guard, async () => actionFail("invalid_input"));
    expect(result).toEqual({ data: null, error: { code: "invalid_input" } });
  });

  it("turns an edit of a stale version into a conflict", async () => {
    const result = await withAction("test", guard, async () => {
      throw Object.assign(new Error("concurrent_modification: row updated by another session"), {
        code: "40001",
      });
    });
    expect(result.error?.code).toBe("conflict");
  });
});
