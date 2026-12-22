import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockToAppError, mockReportError, mockChannel } = vi.hoisted(() => {
  const channelStub = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnThis(),
    unsubscribe: vi.fn().mockResolvedValue(undefined),
  };
  return {
    mockRpc: vi.fn(),
    mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
    mockReportError: vi.fn(),
    mockChannel: vi.fn(() => channelStub),
  };
});

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
    channel: mockChannel,
    removeChannel: vi.fn(),
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  })),
}));

vi.mock("@repo/db/errors", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toAppError: mockToAppError,
}));

vi.mock("@/lib/observability", () => ({
  reportError: mockReportError,
}));

vi.mock("@/lib/admin/server-actions", () => ({}));

import {
  useAdminUsers,
  useUpdateUserRole,
  useDeactivateUser,
  useReactivateUser,
} from "@/lib/hooks/use-admin-users";
import { adminUsersKeys } from "@repo/hooks";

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
  updated_at: "2025-02-02T00:00:00Z",
  deactivated_at: null,
  last_sign_in_at: null,
  last_active_at: null,
};

const RPC_RESPONSE = { data: [RAW_USER], total: 1, page: 1, page_size: 10, total_pages: 1 };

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
      if (d == null) throw new Error("still loading");
      const [user] = d.users;
      if (!user) throw new Error("no user");
      expect(user.id).toBe("user-111");
      expect(user.firstName).toBe("Elena");
      expect(user.lastName).toBe("Reyes");
      expect(user.appRole).toBe("standard");
      expect(user.orgRole).toBe("member");
      expect(user.isActive).toBe(true);
      expect(user.createdAt).toBe("2025-02-01T00:00:00Z");
    });
  });

  it("returns pagination fields (total, page, pageSize, totalPages)", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (d == null) throw new Error("still loading");
      expect(d.total).toBe(1);
      expect(d.page).toBe(1);
      expect(d.pageSize).toBe(10);
      expect(d.totalPages).toBe(1);
    });
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("caches data under a query key that starts with adminKeys.all", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    const { result } = renderHook(() => useAdminUsers(ADMIN_PARAMS), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const cached = queryClient.getQueriesData({ queryKey: adminUsersKeys.all });
    expect(cached.length).toBeGreaterThan(0);
  });
});

describe("useUpdateUserRole", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls update_user_app_role RPC with userId and newRole", async () => {
    mockRpc.mockResolvedValue({ data: { id: "user-111", updated_at: "version-2" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-111", newRole: "admin", expectedUpdatedAt: "version-1" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("update_user_app_role", {
      p_user_id: "user-111",
      p_new_role: "admin",
      p_expected_updated_at: "version-1",
    });
  });

  it("fails when the reply has no version, which the next save needs to detect a conflict", async () => {
    mockRpc.mockResolvedValue({ data: { id: "user-111" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-111", newRole: "admin", expectedUpdatedAt: "version-1" });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toContain("updated_at invalid_type");
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({
      userId: "user-222",
      newRole: "standard",
      expectedUpdatedAt: "version-1",
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("calls reportError on mutation error", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "denied", details: "", hint: "" },
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateUserRole(), { wrapper: Wrapper });
    result.current.mutate({ userId: "user-333", newRole: "admin", expectedUpdatedAt: "version-1" });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockReportError).toHaveBeenCalled();
  });
});

describe("useDeactivateUser", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls deactivate_user RPC with userId", async () => {
    mockRpc.mockResolvedValue({ data: { status: "ok", user_id: "user-444" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-444");

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("deactivate_user", { p_user_id: "user-444" });
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-555");

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });
});

describe("useReactivateUser", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls reactivate_user RPC with userId", async () => {
    mockRpc.mockResolvedValue({ data: { status: "ok", user_id: "user-666" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useReactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-666");

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("reactivate_user", { p_user_id: "user-666" });
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useReactivateUser(), { wrapper: Wrapper });
    result.current.mutate("user-777");

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });
});
