// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAdmin, mockLogError, mockLogAudit, mockRpc, mockUpdateTag } = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
  mockLogError: vi.fn(),
  mockLogAudit: vi.fn(),
  mockRpc: vi.fn(),
  mockUpdateTag: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAuthAction: vi.fn(),
  requireActiveUserAction: vi.fn(),
  requireAdminAction: mockRequireAdmin,
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAudit: mockLogAudit,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: mockUpdateTag,
}));

vi.mock("@/lib/settings/get-public-app-settings", () => ({
  PUBLIC_APP_SETTINGS_TAG: "public-app-settings",
}));

const SAVED = {
  key: "app_name",
  value: "Pareto",
  description: "Application display name",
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
  mockLogAudit.mockResolvedValue(undefined);
});

import { updateAppSettingAction } from "@/lib/settings/server-actions";

const SEEN = "2026-05-02T01:00:00Z";
const save = (setting: { key: string; value: unknown }) =>
  updateAppSettingAction({ ...setting, expectedUpdatedAt: SEEN });

describe("updateAppSettingAction", () => {
  it("sends the trimmed value with the version of the edit, and returns the saved setting", async () => {
    const result = await save({ key: "app_name", value: " Pareto " });
    expect(result).toEqual({
      data: {
        key: "app_name",
        value: "Pareto",
        description: "Application display name",
        updatedAt: "2026-05-02T02:00:00Z",
      },
      error: null,
    });
    expect(mockRpc).toHaveBeenCalledExactlyOnceWith("update_app_setting", {
      p_key: "app_name",
      p_value: "Pareto",
      p_expected_updated_at: SEEN,
    });
  });

  it("reports a conflict when another admin saved first", async () => {
    const error = { code: "40001", message: "concurrent_modification" };
    mockRpc.mockReturnValueOnce({ single: async () => ({ data: null, error }) });
    const result = await save({ key: "app_name", value: "Pareto" });
    expect(result.error?.code).toBe("conflict");
  });

  it.each([
    { key: "app_name", value: { invalid_field: 1 } },
    { key: "app_name", value: "" },
    { key: "app_name", value: "   " },
    { key: "app_name", value: "a".repeat(101) },
    { key: "auth_magic_link_enabled", value: "false" },
    { key: "branding", value: "unknown" },
  ])("refuses $key with $value", async (setting) => {
    expect((await save(setting)).error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each(["auth_magic_link_enabled", "email_welcome_enabled"])(
    "saves the switch %s and refreshes what a visitor reads",
    async (key) => {
      expect((await save({ key, value: false })).error).toBeNull();
      expect(mockRpc).toHaveBeenCalledWith(
        "update_app_setting",
        expect.objectContaining({ p_key: key, p_value: false }),
      );
      expect(mockUpdateTag).toHaveBeenCalledWith("public-app-settings");
    },
  );

  it("leaves the audit row to the database function", async () => {
    expect((await save({ key: "app_name", value: "Pareto" })).error).toBeNull();
    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});
