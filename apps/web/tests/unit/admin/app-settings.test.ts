// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAdmin, mockRpc, mockUpdateTag } = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
  mockRpc: vi.fn(),
  mockUpdateTag: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireActiveUserAction: vi.fn(),
  requireAdminAction: mockRequireAdmin,
}));

vi.mock("@/lib/logging", () => ({
  logError: vi.fn(),
}));

vi.mock("@/lib/supabase/anon", () => ({ createAnonServerClient: vi.fn() }));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (load: unknown) => load,
  updateTag: mockUpdateTag,
}));

const SAVED = {
  key: "auth_magic_link_enabled",
  value: false,
  description: "Whether the login page offers a sign-in link",
  updated_at: "2026-05-02T02:00:00Z",
};

const FAKE_CTX = {
  user: { id: "u1" },
  supabase: { rpc: mockRpc },
  profile: { app_role: "admin" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAdmin.mockResolvedValue(FAKE_CTX);
  mockRpc.mockReturnValue({ single: async () => ({ data: SAVED, error: null }) });
});

import { updateAppSettingAction } from "@/lib/settings/server-actions";

const SEEN = "2026-05-02T01:00:00Z";
const save = (setting: { key: string; value: unknown }) =>
  updateAppSettingAction({ ...setting, expectedUpdatedAt: SEEN });

describe("updateAppSettingAction", () => {
  it("sends the value with the version of the edit, and returns the saved setting", async () => {
    const result = await save({ key: "auth_magic_link_enabled", value: false });
    expect(result).toEqual({
      data: {
        key: "auth_magic_link_enabled",
        value: false,
        description: "Whether the login page offers a sign-in link",
        updatedAt: "2026-05-02T02:00:00Z",
      },
      error: null,
    });
    expect(mockRpc).toHaveBeenCalledExactlyOnceWith("update_app_setting", {
      p_key: "auth_magic_link_enabled",
      p_value: false,
      p_expected_updated_at: SEEN,
    });
    expect(mockUpdateTag).toHaveBeenCalledWith("public-app-settings");
  });

  it.each([
    { key: "app_name", value: "Pareto" },
    { key: "auth_magic_link_enabled", value: "false" },
    { key: "branding", value: "unknown" },
  ])("refuses $key with $value", async (setting) => {
    expect((await save(setting)).error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("saves the switch of an email", async () => {
    expect((await save({ key: "email_welcome_enabled", value: false })).error).toBeNull();
    expect(mockRpc.mock.lastCall?.[1]).toMatchObject({ p_key: "email_welcome_enabled" });
  });
});
