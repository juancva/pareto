/**
 * Unit tests for lib/hooks/use-admin-users.ts
 * P1 — admin mutations call logAdminAction server action on success, which is the audit trail.
 *
 * useAdminUsers: calls get_admin_users RPC with filter params, maps snake_case to camelCase.
 * useUpdateUserRole: calls update_user_app_role RPC and fires logAdminAction with before/after data.
 * useDeactivateUser / useReactivateUser: call respective RPCs and fire logAdminAction.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockLogAdminAction, mockToAppError, mockReportError, mockChannel } = vi.hoisted(
  () => {
    const channelStub = {
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
      unsubscribe: vi.fn().mockResolvedValue(undefined),
    };
    return {
      mockRpc: vi.fn(),
      mockLogAdminAction: vi.fn().mockResolvedValue(undefined),
      mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
      mockReportError: vi.fn(),
      mockChannel: vi.fn(() => channelStub),
    };
  },
);

// auth mock needed for use-realtime-admin-users.ts (onAuthStateChange TOKEN_REFRESHED guard)
vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
    channel: mockChannel,
    removeChannel: vi.fn(),
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  })),
}));

vi.mock("@pareto/db/errors", () => ({
  toAppError: mockToAppError,
}));

vi.mock("@/lib/observability", () => ({
  reportError: mockReportError,
}));

vi.mock("@/lib/admin/server-actions", () => ({
  logAdminAction: mockLogAdminAction,
}));

import {
  useAdminUsers,
  useUpdateUserRole,
  useDeactivateUser,
  useReactivateUser,
} from "@/lib/hooks/use-admin-users";
import { adminUsersKeys } from "@pareto/hooks";

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

const ADMIN_PARAMS = { page: 1, pageSize: 10, search: "", role: null, status: null };

const RAW_USER = {
  id: "user-111",
  email: "elena.reyes@example.com",
  first_name: "Elena",
  last_name: "Reyes",
  avatar_url: null,
  app_role: "standard" as const,
  org_role: "member" as const,
  is_active: true,
  created_at: "2025-02-01T00:00:00Z",
  deactivated_at: null,
};

const RPC_RESPONSE = { data: [RAW_USER], total: 1, page: 1, page_size: 10, total_pages: 1 };

// ─── useAdminUsers ────────────────────────────────────────────────────────────

describe("useAdminUsers", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls get_admin_users RPC with filter params", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "get_admin_users",
      expect.objectContaining({
        p_page: 1,
        p_page_size: 10,
        p_search: "",
        p_role: undefined,
        p_status: undefined,
      }),
    );
  });

  it("transforms snake_case user to camelCase AdminUser DTO", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (!result.current.isSuccess || d == null) return false;
      const user = d.users[0];
      expect(user.id).toBe("user-111");
      expect(user.firstName).toBe("Elena");
      expect(user.lastName).toBe("Reyes");
      expect(user.appRole).toBe("standard");
      expect(user.orgRole).toBe("member");
      expect(user.isActive).toBe(true);
      expect(user.createdAt).toBe("2025-02-01T00:00:00Z");
      return true;
    });
  });

  it("returns pagination fields (total, page, pageSize, totalPages)", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (!result.current.isSuccess || d == null) return false;
      expect(d.total).toBe(1);
      expect(d.page).toBe(1);
      expect(d.pageSize).toBe(10);
      expect(d.totalPages).toBe(1);
      return true;
    });
  });

  it("handles empty users array from RPC gracefully", async () => {
    mockRpc.mockResolvedValue({
      data: { data: null, total: 0, page: 1, page_size: 10, total_pages: 1 },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (!result.current.isSuccess || d == null) return false;
      expect(d.users).toEqual([]);
      return true;
    });
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("caches data under a query key that starts with adminKeys.all", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => result.current.isSuccess && result.current.data != null);
    // adminUsersKeys.list(filters) key starts with adminUsersKeys.all (["admin", "users"])
    const cached = queryClient.getQueriesData({ queryKey: adminUsersKeys.all });
    expect(cached.length).toBeGreaterThan(0);
  });
});

// ─── useUpdateUserRole ────────────────────────────────────────────────────────

describe("useUpdateUserRole", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls update_user_app_role RPC with userId and newRole", async () => {
    mockRpc.mockResolvedValue({ data: { id: "user-111", app_role: "admin" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-111", newRole: "admin" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("update_user_app_role", {
      p_user_id: "user-111",
      p_new_role: "admin",
    });
  });

  it("fires logAdminAction on success with before/after role data", async () => {
    mockRpc.mockResolvedValue({ data: { id: "user-111", app_role: "admin" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-111", newRole: "admin" });

    await waitFor(() => result.current.isSuccess);
    expect(mockLogAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: "user-111",
        afterData: { app_role: "admin" },
      }),
    );
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-222", newRole: "standard" });

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("calls reportError on mutation error", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "denied", details: "", hint: "" },
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-333", newRole: "admin" });

    await waitFor(() => result.current.isError);
    expect(mockReportError).toHaveBeenCalled();
  });
});

// ─── useDeactivateUser ────────────────────────────────────────────────────────

describe("useDeactivateUser", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls deactivate_user RPC with userId", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-444");

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("deactivate_user", { p_user_id: "user-444" });
  });

  it("fires logAdminAction on success", async () => {
    // RPC returns idempotent envelope (status: 'ok' | 'no_change') since
    // 20260510222619. Audit fires only when status === 'ok'.
    mockRpc.mockResolvedValue({
      data: { status: "ok", user_id: "user-444" },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-444");

    await waitFor(() => result.current.isSuccess);
    expect(mockLogAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: "user-444" }),
    );
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-555");

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });
});

// ─── useReactivateUser ────────────────────────────────────────────────────────

describe("useReactivateUser", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls reactivate_user RPC with userId", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useReactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-666");

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("reactivate_user", { p_user_id: "user-666" });
  });

  it("fires logAdminAction on success", async () => {
    mockRpc.mockResolvedValue({
      data: { status: "ok", user_id: "user-666" },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useReactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-666");

    await waitFor(() => result.current.isSuccess);
    expect(mockLogAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: "user-666" }),
    );
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useReactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-777");

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });
});
