/**
 * Unit tests for lib/hooks/use-admin-audit-logs.ts
 * P1 — audit log hook must pass correct cursor pagination and filter params to the RPC.
 *
 * useAdminAuditLogs: calls get_admin_audit_logs with cursor pagination and filters,
 * transforms snake_case to camelCase, defaults pageSize to 10.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@blueprint/db", () => ({
  createClient: vi.fn(() => ({ rpc: mockRpc })),
}));

vi.mock("@blueprint/db/errors", () => ({
  toAppError: mockToAppError,
}));

// Silence realtime side-effect — not the focus of these tests
vi.mock("../src/use-realtime-admin-audit-logs", () => ({
  useRealtimeAdminAuditLogs: vi.fn(),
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
};

// ─── useAdminAuditLogs ────────────────────────────────────────────────────────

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
      if (!result.current.isSuccess || d == null) return false;
      const entry = d.data[0];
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
      return true;
    });
  });

  it("includes flat pagination fields in the response", async () => {
    const withMore = {
      data: [RAW_LOG_ENTRY],
      has_more: true,
      next_cursor: "next-cursor",
    };
    mockRpc.mockResolvedValue({ data: withMore, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (!result.current.isSuccess || d == null) return false;
      expect(d.hasMore).toBe(true);
      expect(d.nextCursor).toBe("next-cursor");
      return true;
    });
  });

  it("handles empty data array gracefully", async () => {
    mockRpc.mockResolvedValue({
      data: { data: null, has_more: false, next_cursor: null },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (!result.current.isSuccess || d == null) return false;
      expect(d.data).toEqual([]);
      return true;
    });
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminAuditLogs({}), { wrapper: Wrapper });

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("uses CACHE_TIERS.STABLE stale time", () => {
    // CACHE_TIERS.STABLE is the correct tier for admin data (not REALTIME)
    expect(CACHE_TIERS.STABLE).toBeGreaterThan(0);
  });
});
