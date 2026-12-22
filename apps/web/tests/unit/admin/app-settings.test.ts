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

const FAKE_CTX = {
  user: { id: "u1" },
  supabase: { rpc: mockRpc },
  profile: { app_role: "admin" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAdmin.mockResolvedValue(FAKE_CTX);
  mockRpc.mockResolvedValue({ data: null, error: null });
  mockLogAudit.mockResolvedValue(undefined);
});

import { upsertAppSettingAction } from "@/lib/actions/app-settings";

describe("upsertAppSettingAction — discriminated union (Wave 3A)", () => {
  it("accepts a valid app_name string value", async () => {
    const result = await upsertAppSettingAction({
      key: "app_name",
      value: "Pareto",
      isPublic: true,
    });
    expect(result.error).toBeNull();
    expect(mockRpc).toHaveBeenCalledWith(
      "upsert_app_setting",
      expect.objectContaining({ p_key: "app_name", p_value: "Pareto" }),
    );
  });

  it("sends the version that the edit started from", async () => {
    await upsertAppSettingAction({
      key: "app_name",
      value: "Pareto",
      expectedUpdatedAt: "2026-05-02T01:00:00Z",
    });
    expect(mockRpc).toHaveBeenCalledWith(
      "upsert_app_setting",
      expect.objectContaining({ p_expected_updated_at: "2026-05-02T01:00:00Z" }),
    );
  });

  it("reports a conflict when another admin saved first", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "40001", message: "concurrent_modification" },
    });
    const result = await upsertAppSettingAction({ key: "app_name", value: "Pareto" });
    expect(result.error?.code).toBe("conflict");
  });

  it("accepts a valid support_email", async () => {
    const result = await upsertAppSettingAction({
      key: "support_email",
      value: "ops@example.com",
      isPublic: true,
    });
    expect(result.error).toBeNull();
    expect(mockRpc).toHaveBeenCalled();
  });

  it("rejects support_email with a non-email value", async () => {
    const result = await upsertAppSettingAction({
      key: "support_email",
      value: "not-an-email",
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects app_name with a non-string value (object shape)", async () => {
    const result = await upsertAppSettingAction({
      key: "app_name",
      value: { invalid_field: 1 },
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects unknown keys (not in the discriminated union)", async () => {
    const result = await upsertAppSettingAction({
      key: "branding",
      value: { primaryColor: "#000" },
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects support_email with empty string", async () => {
    const result = await upsertAppSettingAction({
      key: "support_email",
      value: "",
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects app_name exceeding max length", async () => {
    const result = await upsertAppSettingAction({
      key: "app_name",
      value: "a".repeat(200),
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("upsertAppSettingAction — auth_magic_link_enabled variant", () => {
  it("accepts a boolean value and pins is_public=true + value_type=boolean via defaults", async () => {
    const result = await upsertAppSettingAction({
      key: "auth_magic_link_enabled",
      value: false,
    });
    expect(result.error).toBeNull();
    expect(mockRpc).toHaveBeenCalledWith(
      "upsert_app_setting",
      expect.objectContaining({
        p_key: "auth_magic_link_enabled",
        p_value: false,
        p_value_type: "boolean",
        p_is_public: true,
      }),
    );
  });

  it("rejects a non-boolean value", async () => {
    const result = await upsertAppSettingAction({
      key: "auth_magic_link_enabled",
      value: "false",
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects isPublic=false (the login page reads this flag as anon)", async () => {
    const result = await upsertAppSettingAction({
      key: "auth_magic_link_enabled",
      value: true,
      isPublic: false,
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("invalidates the public settings cache tag after a successful update", async () => {
    await upsertAppSettingAction({
      key: "auth_magic_link_enabled",
      value: false,
    });
    expect(mockUpdateTag).toHaveBeenCalledWith("public-app-settings");
  });
});

describe("upsertAppSettingAction — audit trail", () => {
  it("writes a fire-and-forget audit entry post-rpc with the key as entityId", async () => {
    await upsertAppSettingAction({
      key: "app_name",
      value: "Pareto",
      isPublic: true,
    });

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "u1",
        action: "setting.updated",
        entityType: "setting",
        entityId: "app_name",
        afterData: expect.objectContaining({
          value: "Pareto",
          isPublic: true,
        }),
      }),
    );
  });

  it("does not write an audit entry when the RPC fails", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "boom" } });

    await upsertAppSettingAction({
      key: "app_name",
      value: "Pareto",
      isPublic: true,
    });

    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});
