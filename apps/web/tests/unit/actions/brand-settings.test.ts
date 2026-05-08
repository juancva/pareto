import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAdmin, mockLogError, mockLogAudit, mockRpc, mockRevalidatePath } = vi.hoisted(
  () => ({
    mockRequireAdmin: vi.fn(),
    mockLogError: vi.fn(),
    mockLogAudit: vi.fn(),
    mockRpc: vi.fn(),
    mockRevalidatePath: vi.fn(),
  }),
);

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
  revalidatePath: mockRevalidatePath,
  revalidateTag: vi.fn(),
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

import { updateBrandSettingsAction } from "@/lib/actions/brand-settings";

const VALID_PAYLOAD = {
  primaryColor: "#1a2b3c",
  fontFamily: "Inter",
  borderRadius: 8,
  appName: "Pareto",
  logoPath: null,
};

describe("updateBrandSettingsAction", () => {
  describe("auth + admin guard", () => {
    it("returns actionFail with auth_required when no session exists", async () => {
      mockRequireAdmin.mockResolvedValue({
        data: null,
        error: { code: "auth_required", message: "You must be signed in." },
      });

      const result = await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("auth_required");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("returns actionFail with forbidden when caller is not admin", async () => {
      mockRequireAdmin.mockResolvedValue({
        data: null,
        error: { code: "forbidden", message: "You do not have permission to perform this action." },
      });

      const result = await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("forbidden");
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  describe("schema validation", () => {
    it("rejects invalid hex color", async () => {
      const result = await updateBrandSettingsAction({ ...VALID_PAYLOAD, primaryColor: "#zzz000" });

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("invalid_input");
      expect(mockRequireAdmin).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects empty font family", async () => {
      const result = await updateBrandSettingsAction({ ...VALID_PAYLOAD, fontFamily: "" });

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("invalid_input");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects negative border radius", async () => {
      const result = await updateBrandSettingsAction({ ...VALID_PAYLOAD, borderRadius: -1 });

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("invalid_input");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects empty app name", async () => {
      const result = await updateBrandSettingsAction({ ...VALID_PAYLOAD, appName: "" });

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("invalid_input");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects app name exceeding max length", async () => {
      const result = await updateBrandSettingsAction({
        ...VALID_PAYLOAD,
        appName: "a".repeat(101),
      });

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("invalid_input");
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  describe("happy path", () => {
    it("calls update_brand_settings RPC with validated payload and returns actionOk", async () => {
      const result = await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(result.error).toBeNull();
      expect(result.data).toBeNull();
      expect(mockRpc).toHaveBeenCalledWith(
        "update_brand_settings",
        expect.objectContaining({ p_brand_settings: expect.any(Object) }),
      );
    });

    it("writes an audit entry post-rpc with the actor id and the new settings", async () => {
      await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "u1",
          action: "setting.updated",
          entityType: "setting",
          entityId: "brand_settings",
          afterData: expect.objectContaining({ appName: "Pareto" }),
        }),
      );
    });

    it("does not write an audit entry when the RPC fails", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } });

      await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("accepts a logoPath string up to 500 characters", async () => {
      const result = await updateBrandSettingsAction({
        ...VALID_PAYLOAD,
        logoPath: "/uploads/logo.png",
      });

      expect(result.error).toBeNull();
      expect(mockRpc).toHaveBeenCalledOnce();
    });

    it("accepts borderRadius at the max boundary (16)", async () => {
      const result = await updateBrandSettingsAction({ ...VALID_PAYLOAD, borderRadius: 16 });

      expect(result.error).toBeNull();
      expect(mockRpc).toHaveBeenCalledOnce();
    });
  });

  describe("RPC error propagation", () => {
    it("maps a generic RPC error to unexpected via withAction catch", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "DB connection lost" } });

      const result = await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("unexpected");
      expect(mockLogError).toHaveBeenCalledWith(
        "action.brand-settings.update",
        "DB connection lost",
        undefined,
      );
    });

    it("maps Postgres 42501 to forbidden", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "permission denied", code: "42501" },
      });

      const result = await updateBrandSettingsAction(VALID_PAYLOAD);

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("forbidden");
    });
  });
});
