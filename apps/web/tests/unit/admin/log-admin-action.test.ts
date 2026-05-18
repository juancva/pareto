/**
 * @priority P1
 * @domain admin
 *
 * P1 - logAdminAction is the audit channel for admin mutations (ADR-0082).
 * Security: gated by requireAdminAction so non-admin callers cannot inject
 * fake admin-action audit rows via the Server Action endpoint.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockLogAudit, mockLogError, mockRequireAdminAction } = vi.hoisted(() => ({
  mockLogAudit: vi.fn(),
  mockLogError: vi.fn(),
  mockRequireAdminAction: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAdminAction: mockRequireAdminAction,
}));

vi.mock("@/lib/logging", () => ({
  logAudit: mockLogAudit,
  logError: mockLogError,
}));

vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.test" },
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    auth: { admin: { generateLink: vi.fn(), updateUserById: vi.fn() } },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: vi.fn() }) }) }),
  }),
}));

const BASE_PARAMS = {
  action: "setting.updated" as const,
  entityType: "setting" as const,
  entityId: "setting-abc",
};

const ADMIN_CTX = {
  user: { id: "admin-user-1" },
  profile: { id: "admin-user-1", app_role: "admin", is_active: true },
  supabase: {},
};

const FORBIDDEN_CTX = {
  error: "forbidden" as const,
  message: "You do not have permission to perform this action.",
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAdminAction.mockResolvedValue(ADMIN_CTX);
  mockLogAudit.mockResolvedValue(undefined);
  mockLogError.mockResolvedValue(undefined);
});

import { logAdminAction } from "@/lib/admin/server-actions";

describe("logAdminAction", () => {
  describe("admin guard (P0 security)", () => {
    it("calls requireAdminAction before writing the audit row", async () => {
      await logAdminAction(BASE_PARAMS);

      expect(mockRequireAdminAction).toHaveBeenCalledOnce();
      expect(mockLogAudit).toHaveBeenCalledOnce();
    });

    it("does NOT call logAudit when caller is not admin (forbidden)", async () => {
      mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);

      await expect(logAdminAction(BASE_PARAMS)).resolves.toBeUndefined();

      expect(mockLogAudit).not.toHaveBeenCalled();
      expect(mockLogError).toHaveBeenCalledWith(
        "logAdminAction",
        "forbidden",
        expect.objectContaining({ reason: "forbidden" }),
      );
    });

    it("uses ctx.user.id (server-derived), ignoring any client-supplied userId", async () => {
      await logAdminAction({
        ...BASE_PARAMS,
        // Even if attacker injects userId, schema strips it; ctx.user.id wins.
        userId: "attacker-spoofed-id",
      } as unknown);

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "admin-user-1" }),
      );
    });
  });

  describe("Zod validation (P1 security)", () => {
    it("rejects unknown action strings (no audit row written)", async () => {
      await expect(
        logAdminAction({ ...BASE_PARAMS, action: "user.evil_admin_op" }),
      ).resolves.toBeUndefined();

      expect(mockLogAudit).not.toHaveBeenCalled();
      expect(mockRequireAdminAction).not.toHaveBeenCalled();
      expect(mockLogError).toHaveBeenCalledWith(
        "logAdminAction",
        "invalid_input",
        expect.any(Object),
      );
    });

    it("rejects unknown entityType values", async () => {
      await expect(
        logAdminAction({ ...BASE_PARAMS, entityType: "invoice" }),
      ).resolves.toBeUndefined();

      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("rejects empty entityId", async () => {
      await expect(logAdminAction({ ...BASE_PARAMS, entityId: "" })).resolves.toBeUndefined();

      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("rejects non-object input", async () => {
      await expect(logAdminAction("not-an-object")).resolves.toBeUndefined();
      await expect(logAdminAction(null)).resolves.toBeUndefined();
      await expect(logAdminAction(undefined)).resolves.toBeUndefined();

      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("happy path", () => {
    it("passes entityType and entityId through unchanged", async () => {
      await logAdminAction({
        ...BASE_PARAMS,
        entityType: "user",
        entityId: "user-xyz",
      });

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: "user", entityId: "user-xyz" }),
      );
    });

    it("includes beforeData and afterData when provided", async () => {
      await logAdminAction({
        ...BASE_PARAMS,
        beforeData: { name: "old" },
        afterData: { name: "new" },
      });

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          beforeData: { name: "old" },
          afterData: { name: "new" },
        }),
      );
    });

    it("calls logAudit exactly once with the correct shape", async () => {
      await logAdminAction(BASE_PARAMS);

      expect(mockLogAudit).toHaveBeenCalledTimes(1);
      expect(mockLogAudit).toHaveBeenCalledWith({
        userId: "admin-user-1",
        action: BASE_PARAMS.action,
        entityType: BASE_PARAMS.entityType,
        entityId: BASE_PARAMS.entityId,
        beforeData: undefined,
        afterData: undefined,
      });
    });
  });

  describe("error swallowing (fire-and-forget contract)", () => {
    it("does NOT throw when logAudit throws", async () => {
      mockLogAudit.mockRejectedValue(new Error("DB unavailable"));

      await expect(logAdminAction(BASE_PARAMS)).resolves.toBeUndefined();
    });

    it("calls logError when an exception is caught", async () => {
      mockLogAudit.mockRejectedValue(new Error("RPC failed"));

      await logAdminAction(BASE_PARAMS);

      expect(mockLogError).toHaveBeenCalledWith(
        "logAdminAction",
        "RPC failed",
        expect.objectContaining({ action: BASE_PARAMS.action }),
      );
    });

    it("does NOT throw when requireAdminAction itself throws", async () => {
      mockRequireAdminAction.mockRejectedValue(new Error("Supabase init error"));

      await expect(logAdminAction(BASE_PARAMS)).resolves.toBeUndefined();
      expect(mockLogError).toHaveBeenCalled();
    });
  });
});
