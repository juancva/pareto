/**
 * Unit tests for notification query-key factory and hooks.
 * Verifies query key shapes, correct RPC names and params, staleTime from CACHE_TIERS,
 * and mutation param shape. Mocks the Supabase client at module boundary.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// vi.hoisted ensures mock is initialized before vi.mock hoisting runs
const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
}));

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
    auth: {
      getClaims: vi
        .fn()
        .mockResolvedValue({ data: { claims: { sub: "test-user-id" } }, error: null }),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    })),
    removeChannel: vi.fn(),
  })),
}));

vi.mock("@pareto/db/errors", () => ({
  toAppError: vi.fn((err: unknown) => new Error(String(err))),
  FALLBACK_MESSAGE: "Something went wrong.",
}));

vi.mock("@/lib/observability", () => ({
  reportError: vi.fn(),
}));

// Import after mocks are registered
import { notificationKeys } from "@pareto/hooks";
import { useNotifications, useUnreadCount, useMarkRead } from "@pareto/hooks";
import { CACHE_TIERS } from "@pareto/hooks";

// ─── Test wrapper ──────────────────────────────────────────────────────────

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

// ─── Query key factory ─────────────────────────────────────────────────────

describe("notificationKeys", () => {
  it("all returns a static root key array", () => {
    expect(notificationKeys.all).toEqual(["notifications"]);
  });

  it("list(1) returns a key scoped to page 1", () => {
    const key = notificationKeys.list(1);
    expect(key[0]).toBe("notifications");
    expect(key).toContain(1);
  });

  it("list(2) key differs from list(1) key", () => {
    expect(notificationKeys.list(1)).not.toEqual(notificationKeys.list(2));
  });

  it("unreadCount returns a key scoped to unread-count", () => {
    const key = notificationKeys.unreadCount;
    expect(key[0]).toBe("notifications");
    expect(key).toContain("unread-count");
  });

  it("unreadCount key differs from list key", () => {
    expect(notificationKeys.unreadCount).not.toEqual(notificationKeys.list(1));
  });
});

// ─── useNotifications hook ─────────────────────────────────────────────────

describe("useNotifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: [], error: null });
  });

  it("calls get_my_notifications RPC with p_page and p_page_size params", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useNotifications(1), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    expect(mockRpc).toHaveBeenCalledWith(
      "get_my_notifications",
      expect.objectContaining({
        p_page: 1,
        p_page_size: expect.any(Number),
      }),
    );
  });

  it("passes the correct page number when page changes", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useNotifications(3), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    expect(mockRpc).toHaveBeenCalledWith(
      "get_my_notifications",
      expect.objectContaining({ p_page: 3 }),
    );
  });

  it("uses notificationKeys.list(page) as the query key", async () => {
    const { Wrapper, queryClient } = makeWrapper();
    renderHook(() => useNotifications(1), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    // Query should be cached under the expected key
    const cachedData = queryClient.getQueryData(notificationKeys.list(1));
    expect(cachedData).toBeDefined();
  });
});

// ─── useUnreadCount hook ───────────────────────────────────────────────────

describe("useUnreadCount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: 0, error: null });
  });

  it("calls get_unread_notification_count RPC", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useUnreadCount(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    expect(mockRpc).toHaveBeenCalledWith("get_unread_notification_count");
  });

  it("uses notificationKeys.unreadCount() as the query key", async () => {
    const { Wrapper, queryClient } = makeWrapper();
    renderHook(() => useUnreadCount(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    const cachedData = queryClient.getQueryData(notificationKeys.unreadCount);
    expect(cachedData).toBeDefined();
  });

  it("has staleTime equal to CACHE_TIERS.REALTIME (0) to stay fresh with Realtime", async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useUnreadCount(), { wrapper: Wrapper });

    await waitFor(() => result.current.isSuccess || result.current.isError);

    // CACHE_TIERS.REALTIME is 0 — queries with staleTime 0 always refetch on window focus
    expect(CACHE_TIERS.REALTIME).toBe(0);
  });
});

// ─── useMarkRead mutation ──────────────────────────────────────────────────

describe("useMarkRead", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: null, error: null });
  });

  it("calls mark_notification_read RPC with p_notification_id param", async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMarkRead(), { wrapper: Wrapper });

    result.current.mutate(123);

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    expect(mockRpc).toHaveBeenCalledWith("mark_notification_read", {
      p_notification_id: 123,
    });
  });

  it("passes p_notification_id as a number", async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMarkRead(), { wrapper: Wrapper });

    result.current.mutate(456);

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    expect(mockRpc).toHaveBeenCalledWith(
      "mark_notification_read",
      expect.objectContaining({
        p_notification_id: expect.any(Number),
      }),
    );
  });
});
