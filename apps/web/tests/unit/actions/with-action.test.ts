/**
 * Unit tests for withAction wrapper (P1 - server action infrastructure).
 *
 * Covers:
 *  - guard levels (auth/active/admin) gate correctly
 *  - body errors mapped to ActionError (42501 -> forbidden, PGRST301 -> forbidden, else -> unexpected)
 *  - body returning ActionError short-circuits (no double-wrap)
 *  - revalidate single string + array
 *  - logError called with namespaced action.<name>
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAuth, mockRequireActive, mockRequireAdmin, mockLogError, mockRevalidatePath } =
  vi.hoisted(() => ({
    mockRequireAuth: vi.fn(),
    mockRequireActive: vi.fn(),
    mockRequireAdmin: vi.fn(),
    mockLogError: vi.fn(),
    mockRevalidatePath: vi.fn(),
  }));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAuthAction: mockRequireAuth,
  requireActiveUserAction: mockRequireActive,
  requireAdminAction: mockRequireAdmin,
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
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
    expect(mockRequireAdmin).toHaveBeenCalled();
  });

  it("uses active guard when guard=active", async () => {
    await withAction("test", { guard: "active" }, async () => "value");
    expect(mockRequireActive).toHaveBeenCalled();
  });

  it("returns guard error without invoking fn", async () => {
    mockRequireAuth.mockResolvedValue(actionFail("auth_required", "Sign in"));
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

  it("calls revalidatePath when path provided", async () => {
    await withAction("test", { revalidate: "/admin" }, async () => "ok");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin");
    expect(mockRevalidatePath).toHaveBeenCalledTimes(1);
  });

  it("calls revalidatePath multiple times when array provided", async () => {
    await withAction("test", { revalidate: ["/a", "/b", "/c"] }, async () => "ok");
    expect(mockRevalidatePath).toHaveBeenCalledTimes(3);
  });
});

describe("withAction - error mapping", () => {
  it("maps Postgres 42501 to forbidden", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("permission denied"), { code: "42501" });
    });
    expect(result.error?.code).toBe("forbidden");
  });

  it("maps PostgREST PGRST301 to forbidden", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("rls denied"), { code: "PGRST301" });
    });
    expect(result.error?.code).toBe("forbidden");
  });

  it("maps generic throw to unexpected and logs with namespace", async () => {
    const result = await withAction("test-name", {}, async () => {
      throw new Error("boom");
    });
    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledWith("action.test-name", "boom", undefined);
  });

  it("passes through ActionError returned from fn (no double wrap)", async () => {
    const result = await withAction("test", {}, async () =>
      actionFail("invalid_input", "Bad shape"),
    );
    expect(result.error?.code).toBe("invalid_input");
    expect(result.error?.message).toBe("Bad shape");
  });

  it("does NOT call revalidatePath on error", async () => {
    await withAction("test", { revalidate: "/x" }, async () => {
      throw new Error("boom");
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  // Finding #1: confirm_user_file raises 40001 WITHOUT "concurrent_modification"
  // substring. Must still map to conflict, not unexpected.
  it("maps 40001 to conflict regardless of message content (confirm_user_file path)", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("File already confirmed for a different entity"), {
        code: "40001",
      });
    });
    expect(result.error?.code).toBe("conflict");
  });

  it("maps 40001 to conflict even when message contains concurrent_modification (upsert_legal_page path)", async () => {
    const result = await withAction("test", {}, async () => {
      throw Object.assign(new Error("concurrent_modification: row updated by another session"), {
        code: "40001",
      });
    });
    expect(result.error?.code).toBe("conflict");
  });
});
