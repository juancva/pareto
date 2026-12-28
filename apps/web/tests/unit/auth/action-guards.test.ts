// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockGetUser, mockRpc, mockLogError, mockLogAudit } = vi.hoisted(() => ({
  mockLogAudit: vi.fn(),
  mockGetUser: vi.fn(),
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAudit: mockLogAudit,
}));

import {
  requireAuthAction,
  requireActiveUserAction,
  requireRoleAction,
  requireAdminAction,
} from "@/lib/auth/action-guards";
import { RAW_PROFILE } from "../../utils/raw-profile";

const FAKE_USER = { id: "00000000-0000-0000-0000-000000000001" } as const;

const ACTIVE_ADMIN = {
  ...RAW_PROFILE,
  id: "00000000-0000-0000-0000-000000000002",
  email: "admin@example.test",
  app_role: "admin" as const,
};

const ACTIVE_STANDARD = { ...ACTIVE_ADMIN, app_role: "standard" as const };
const APP_ACTOR = "00000000-0000-0000-0000-000000000002";
const DEACTIVATED = { ...ACTIVE_ADMIN, is_active: false };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireAuthAction", () => {
  it("returns auth_required when no user", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const result = await requireAuthAction();
    expect("error" in result && result.error?.code).toBe("auth_required");
  });

  it.each([
    ["cannot be reached", new AuthRetryableFetchError("fetch failed", 0), "unavailable"],
    ["answers 503", new AuthRetryableFetchError("down", 503), "unavailable"],
    ["answers 500", new AuthApiError("down", 500, "unexpected_failure"), "unexpected"],
  ])("does not ask to sign in again when Auth %s, and logs it", async (_what, error, code) => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error });
    const result = await requireAuthAction();
    expect("error" in result && result.error?.code).toBe(code);
    expect(mockLogError).toHaveBeenCalledOnce();
  });

  it("asks to sign in again when Auth refuses the session", async () => {
    const error = new AuthApiError("expired", 403, "bad_jwt");
    mockGetUser.mockResolvedValue({ data: { user: null }, error });
    const result = await requireAuthAction();
    expect("error" in result && result.error?.code).toBe("auth_required");
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("returns the client for the verified provider session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    const result = await requireAuthAction();
    expect("supabase" in result).toBe(true);
  });
});

describe("requireActiveUserAction", () => {
  it("returns auth_required when not signed in", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const result = await requireActiveUserAction();
    expect("error" in result && result.error?.code).toBe("auth_required");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("does not ask to sign in again when get_my_profile fails: refuses, and logs the cause", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom", code: "X" } });
    const result = await requireActiveUserAction();
    expect("error" in result && result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledWith(
      "action-guards/get_my_profile",
      "boom",
      expect.objectContaining({ code: "unexpected", providerCode: "X" }),
      { alert: true },
    );
  });

  it("returns deactivated when profile.is_active is false", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: DEACTIVATED, error: null });
    const result = await requireActiveUserAction();
    expect("error" in result && result.error?.code).toBe("deactivated");
  });

  it("returns context when profile is active", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_ADMIN, error: null });
    const result = await requireActiveUserAction();
    expect("profile" in result).toBe(true);
    if ("profile" in result) {
      expect(result.profile.app_role).toBe("admin");
    }
  });
});

describe("requireRoleAction", () => {
  it("returns forbidden when role mismatch", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_STANDARD, error: null });
    const result = await requireRoleAction("admin", "legal-pages.upsert");
    expect("error" in result && result.error?.code).toBe("forbidden");
  });

  it("returns context when role matches", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_ADMIN, error: null });
    const result = await requireRoleAction("admin", "legal-pages.upsert");
    expect("profile" in result).toBe(true);
  });

  it("propagates upstream errors (deactivated)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: DEACTIVATED, error: null });
    const result = await requireRoleAction("admin", "legal-pages.upsert");
    expect("error" in result && result.error?.code).toBe("deactivated");
  });
});

describe("requireRoleAction: refusals leave a record", () => {
  const refusal = (reason: string) => ({
    userId: APP_ACTOR,
    action: "access.refused",
    afterData: { attempted_action: "legal-pages.upsert", reason },
  });

  it.each([
    ["forbidden", ACTIVE_STANDARD],
    ["deactivated", DEACTIVATED],
  ])("records who tried, what and why: %s", async (reason, profile) => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: profile, error: null });

    await requireRoleAction("admin", "legal-pages.upsert");

    expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(refusal(reason)));
  });

  it("still refuses when the record cannot be written", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_STANDARD, error: null });
    mockLogAudit.mockRejectedValue(new Error("log table is down"));

    const result = await requireRoleAction("admin", "legal-pages.upsert");

    expect("error" in result && result.error?.code).toBe("forbidden");
    expect(mockLogError).toHaveBeenCalledOnce();
  });

  it("stops recording a flood of the same refusal, and keeps refusing", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: { ...ACTIVE_STANDARD, id: "flooding-actor" }, error: null });

    const results = [];
    for (let i = 0; i < 50; i++) results.push(await requireRoleAction("admin", "users.export"));

    expect(mockLogAudit.mock.calls.length).toBeGreaterThan(0);
    expect(mockLogAudit.mock.calls.length).toBeLessThan(50);
    expect(results.every((r) => "error" in r && r.error?.code === "forbidden")).toBe(true);

    mockLogAudit.mockClear();
    await requireRoleAction("admin", "legal-pages.upsert");
    mockRpc.mockResolvedValue({ data: { ...ACTIVE_STANDARD, id: "another-actor" }, error: null });
    await requireRoleAction("admin", "users.export");
    expect(mockLogAudit).toHaveBeenCalledTimes(2);
  });

  it("records nothing when the action is allowed", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_ADMIN, error: null });
    await requireRoleAction("admin", "legal-pages.upsert");
    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});

describe("requireAdminAction", () => {
  it("is sugar for requireRoleAction(admin)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_ADMIN, error: null });
    const result = await requireAdminAction("legal-pages.upsert");
    expect("profile" in result).toBe(true);
    if ("profile" in result) {
      expect(result.profile.app_role).toBe("admin");
    }
  });

  it("returns forbidden for standard user", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_STANDARD, error: null });
    const result = await requireAdminAction("legal-pages.upsert");
    expect("error" in result && result.error?.code).toBe("forbidden");
  });
});
