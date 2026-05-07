import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetUser, mockLogAudit, mockLogError, mockCreateClient } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockLogAudit: vi.fn(),
  mockLogError: vi.fn(),
  mockCreateClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

vi.mock("@/lib/logging", () => ({
  logAudit: mockLogAudit,
  logError: mockLogError,
}));

const BASE_PARAMS = {
  action: "setting.updated" as const,
  entityType: "setting" as const,
  entityId: "setting-abc",
};

function makeSupabase(userId: string | null = "admin-user-1") {
  return {
    auth: {
      getUser: mockGetUser.mockResolvedValue({ data: { user: userId ? { id: userId } : null } }),
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCreateClient.mockResolvedValue(makeSupabase("admin-user-1"));
  mockLogAudit.mockResolvedValue(undefined);
  mockLogError.mockResolvedValue(undefined);
});

import { logAdminAction } from "@/lib/admin/server-actions";

describe("logAdminAction", () => {
  describe("user resolution", () => {
    it("fetches the current user from the session and passes their id to logAudit", async () => {
      await logAdminAction(BASE_PARAMS);

      expect(mockGetUser).toHaveBeenCalledOnce();
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "admin-user-1" }),
      );
    });

    it("passes entityType and entityId to logAudit exactly", async () => {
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
  });

  describe("logAudit call", () => {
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

  describe("error swallowing", () => {
    it("does NOT throw when logAudit throws (fire-and-forget)", async () => {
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

    it("does NOT throw when createClient itself throws", async () => {
      mockCreateClient.mockRejectedValue(new Error("Supabase init error"));

      await expect(logAdminAction(BASE_PARAMS)).resolves.toBeUndefined();
      expect(mockLogError).toHaveBeenCalled();
    });
  });

  describe("missing user (unauthenticated)", () => {
    it("does NOT call logAudit and does NOT throw when no user is in session", async () => {
      mockCreateClient.mockResolvedValue(makeSupabase(null));

      await expect(logAdminAction(BASE_PARAMS)).resolves.toBeUndefined();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });
});
