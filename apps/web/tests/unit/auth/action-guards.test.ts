/**
 * Unit tests for action-guards (P0 - auth/security domain).
 *
 * Tests the non-redirecting guards used by server actions:
 * - requireAuthAction: JWT-only (getUser)
 * - requireActiveUserAction: + DB profile + is_active check
 * - requireRoleAction / requireAdminAction: + app_role check
 *
 * Standard: .claude/skills/project-standards/reference/testing-tooling.md (P0)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetUser, mockRpc, mockLogError } = vi.hoisted(() => ({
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
}));

import {
  requireAuthAction,
  requireActiveUserAction,
  requireRoleAction,
  requireAdminAction,
} from "@/lib/auth/action-guards";

const FAKE_USER = { id: "00000000-0000-0000-0000-000000000001" } as const;

const ACTIVE_ADMIN = {
  id: FAKE_USER.id,
  email: "admin@example.com",
  display_name: "Admin",
  app_role: "admin" as const,
  is_active: true,
};

const ACTIVE_STANDARD = { ...ACTIVE_ADMIN, app_role: "standard" as const };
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

  it("returns user + supabase when authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    const result = await requireAuthAction();
    expect("user" in result).toBe(true);
    if ("user" in result) {
      expect(result.user.id).toBe(FAKE_USER.id);
      expect(result.supabase).toBeDefined();
    }
  });
});

describe("requireActiveUserAction", () => {
  it("returns auth_required when not signed in", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const result = await requireActiveUserAction();
    expect("error" in result && result.error?.code).toBe("auth_required");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns auth_required and logs when get_my_profile errors", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom", code: "X" } });
    const result = await requireActiveUserAction();
    expect("error" in result && result.error?.code).toBe("auth_required");
    expect(mockLogError).toHaveBeenCalledWith(
      "action-guards/get_my_profile",
      "boom",
      expect.objectContaining({ code: "X" }),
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
    const result = await requireRoleAction("admin");
    expect("error" in result && result.error?.code).toBe("forbidden");
  });

  it("returns context when role matches", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_ADMIN, error: null });
    const result = await requireRoleAction("admin");
    expect("profile" in result).toBe(true);
  });

  it("propagates upstream errors (deactivated)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: DEACTIVATED, error: null });
    const result = await requireRoleAction("admin");
    expect("error" in result && result.error?.code).toBe("deactivated");
  });
});

describe("requireAdminAction", () => {
  it("is sugar for requireRoleAction(admin)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_ADMIN, error: null });
    const result = await requireAdminAction();
    expect("profile" in result).toBe(true);
    if ("profile" in result) {
      expect(result.profile.app_role).toBe("admin");
    }
  });

  it("returns forbidden for standard user", async () => {
    mockGetUser.mockResolvedValue({ data: { user: FAKE_USER } });
    mockRpc.mockResolvedValue({ data: ACTIVE_STANDARD, error: null });
    const result = await requireAdminAction();
    expect("error" in result && result.error?.code).toBe("forbidden");
  });
});
