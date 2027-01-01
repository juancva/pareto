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
    const fn = vi.fn().mockResolvedValue({ x: 1 });
    expect(await withAction("test", guard, fn)).toEqual({ data: { x: 1 }, error: null });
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

describe("withAction - error mapping", () => {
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
});
