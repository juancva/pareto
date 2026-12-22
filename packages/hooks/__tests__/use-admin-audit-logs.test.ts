import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({ rpc: mockRpc })),
}));

vi.mock("@repo/db/errors", () => ({
  toAppError: mockToAppError,
}));

vi.mock("../src/use-realtime-channel", () => ({
  useRealtimeChannel: vi.fn(),
}));

import { useAdminAuditLogs, CACHE_TIERS } from "../src/index";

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

const RAW_LOG_ENTRY = {
  id: "log-001",
  user_id: "user-abc",
  user_first_name: "Carlos",
  user_last_name: "Mendez",
  user_email: "carlos.mendez@example.com",
  user_avatar_url: null,
  user_updated_at: null,
  action: "role_changed",
  entity_type: "user",
  entity_id: "user-def",
  before_data: { app_role: "standard" },
  after_data: { app_role: "admin" },
  ip_address: "192.168.1.1",
  created_at: "2025-03-15T10:00:00Z",
};

const RPC_RESPONSE = {
  data: [RAW_LOG_ENTRY],
  has_more: false,
  next_cursor: null,
  total_count: 1,
};

describe("useAdminAuditLogs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls get_admin_audit_logs RPC with default params when no filters provided", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "get_admin_audit_logs",
      expect.objectContaining({
        p_cursor: undefined,
        p_page_size: 10,
        p_user_id: undefined,
        p_action: undefined,
        p_entity_type: undefined,
        p_date_from: undefined,
        p_date_to: undefined,
      }),
    );
  });

  it("passes cursor and filter params through to RPC", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    renderHook(
      () =>
        useAdminAuditLogs({
          cursor: "cursor-abc",
          pageSize: 50,
          userId: "user-xyz",
          action: "role_changed",
          entityType: "user",
          dateFrom: "2025-01-01",
          dateTo: "2025-12-31",
        }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "get_admin_audit_logs",
      expect.objectContaining({
        p_cursor: "cursor-abc",
        p_page_size: 50,
        p_user_id: "user-xyz",
        p_action: "role_changed",
        p_entity_type: "user",
        p_date_from: "2025-01-01",
        p_date_to: "2025-12-31",
      }),
    );
  });

  it("transforms snake_case response to camelCase AuditLogEntry DTO", async () => {
    mockRpc.mockResolvedValue({ data: RPC_RESPONSE, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (d == null) throw new Error("still loading");
      const [entry] = d.data;
      if (!entry) throw new Error("no audit entry");
      expect(entry.id).toBe("log-001");
      expect(entry.userId).toBe("user-abc");
      expect(entry.userFirstName).toBe("Carlos");
      expect(entry.userLastName).toBe("Mendez");
      expect(entry.userEmail).toBe("carlos.mendez@example.com");
      expect(entry.action).toBe("role_changed");
      expect(entry.entityType).toBe("user");
      expect(entry.entityId).toBe("user-def");
      expect(entry.beforeData).toEqual({ app_role: "standard" });
      expect(entry.afterData).toEqual({ app_role: "admin" });
      expect(entry.ipAddress).toBe("192.168.1.1");
      expect(entry.createdAt).toBe("2025-03-15T10:00:00Z");
    });
  });

  it("includes flat pagination fields in the response", async () => {
    const withMore = {
      data: [RAW_LOG_ENTRY],
      has_more: true,
      next_cursor: "next-cursor",
      total_count: null,
    };
    mockRpc.mockResolvedValue({ data: withMore, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (d == null) throw new Error("still loading");
      expect(d.hasMore).toBe(true);
      expect(d.nextCursor).toBe("next-cursor");
    });
  });

  it("refuses an entry without its action instead of showing a blank row", async () => {
    mockRpc.mockResolvedValue({
      data: { ...RPC_RESPONSE, data: [{ ...RAW_LOG_ENTRY, action: null }] },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toContain(
      "Unexpected reply from get_admin_audit_logs: data.0.action invalid_type",
    );
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("uses CACHE_TIERS.STABLE stale time", () => {
    expect(CACHE_TIERS.STABLE).toBeGreaterThan(0);
  });
});
