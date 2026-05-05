import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAuth, mockLogError, mockRpc, mockRevalidatePath } = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockLogError: vi.fn(),
  mockRpc: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAuthAction: mockRequireAuth,
  requireActiveUserAction: vi.fn(),
  requireAdminAction: vi.fn(),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
  revalidateTag: vi.fn(),
}));

const FAKE_CTX = {
  user: { id: "user-99" },
  supabase: { rpc: mockRpc },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAuth.mockResolvedValue(FAKE_CTX);
  mockRpc.mockResolvedValue({ data: null, error: null });
});

import { completeOnboardingAction } from "@/lib/actions/onboarding";

describe("completeOnboardingAction", () => {
  describe("auth guard", () => {
    it("returns actionFail with auth_required when no session exists", async () => {
      mockRequireAuth.mockResolvedValue({
        data: null,
        error: { code: "auth_required", message: "You must be signed in." },
      });

      const result = await completeOnboardingAction();

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("auth_required");
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  describe("happy path", () => {
    it("calls complete_onboarding RPC and returns actionOk with null data", async () => {
      const result = await completeOnboardingAction();

      expect(result.error).toBeNull();
      expect(result.data).toBeNull();
      expect(mockRpc).toHaveBeenCalledWith("complete_onboarding");
    });

    it("is idempotent: calling twice both succeed", async () => {
      await completeOnboardingAction();
      await completeOnboardingAction();

      expect(mockRpc).toHaveBeenCalledTimes(2);
    });
  });

  describe("RPC error propagation", () => {
    it("maps a generic RPC error to unexpected", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "DB error", code: "PGRST000" } });

      const result = await completeOnboardingAction();

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("unexpected");
      expect(mockLogError).toHaveBeenCalledWith(
        "action.onboarding.complete",
        "DB error",
        expect.anything(),
      );
    });

    it("maps Postgres 42501 to forbidden", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "permission denied", code: "42501" },
      });

      const result = await completeOnboardingAction();

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("forbidden");
    });

    it("maps thrown exception to unexpected without rethrowing", async () => {
      mockRpc.mockRejectedValue(new Error("Network timeout"));

      const result = await completeOnboardingAction();

      expect(result.data).toBeNull();
      expect(result.error?.code).toBe("unexpected");
      expect(mockLogError).toHaveBeenCalled();
    });
  });

  describe("side-effect resilience", () => {
    it("does not call revalidatePath (no revalidation configured on this action)", async () => {
      await completeOnboardingAction();

      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });
  });
});
