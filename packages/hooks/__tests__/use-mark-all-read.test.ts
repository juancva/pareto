/**
 * Unit tests for useMarkAllRead.
 * P1 — optimistic "mark all read" mutation. A broken rollback would leave the bell
 * showing 0 unread after a failed RPC, hiding real notifications from the user.
 *
 * Covers: optimistic mark-all (already-read rows untouched), unreadCount -> 0,
 * rollback of both lists and count on RPC error, and invalidation on settle.
 *
 * Mock strategy: mock @pareto/db so createClient() returns a client with a
 * controllable rpc(); seed the QueryClient cache with a list + unread count, then
 * mutate and assert the cache transitions.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc } = vi.hoisted(() => ({ mockRpc: vi.fn() }));

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
    // The module under test also defines a ref-counted realtime hook at import
    // time; these stubs keep that path inert (useMarkAllRead does not use them).
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() })),
    removeChannel: vi.fn(),
    auth: {
      getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: "user-1" } } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  })),
}));

vi.mock("@pareto/db/errors", () => ({
  toAppError: vi.fn((e) => (e instanceof Error ? e : new Error(String(e?.message ?? e)))),
}));

import { useMarkAllRead } from "../src/use-notifications";
import { notificationKeys } from "../src/query-keys/notifications";

const LIST_KEY = notificationKeys.list(1);
const COUNT_KEY = notificationKeys.unreadCount;

function seededClient(): QueryClient {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(LIST_KEY, {
    notifications: [
      {
        id: 1,
        title: "unread one",
        body: null,
        type: "system",
        isRead: false,
        readAt: null,
        metadata: null,
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: 2,
        title: "already read",
        body: null,
        type: "info",
        isRead: true,
        readAt: "2026-05-30T00:00:00Z",
        metadata: null,
        createdAt: "2026-05-30T00:00:00Z",
      },
    ],
    totalCount: 2,
    totalPages: 1,
  });
  qc.setQueryData(COUNT_KEY, 1);
  return qc;
}

function wrapperFor(qc: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useMarkAllRead", () => {
  it("optimistically marks every notification read and zeroes the unread count", async () => {
    mockRpc.mockResolvedValue({ error: null });
    const qc = seededClient();
    const { result } = renderHook(() => useMarkAllRead(), { wrapper: wrapperFor(qc) });

    result.current.mutate();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const list = qc.getQueryData<{ notifications: { isRead: boolean; readAt: string | null }[] }>(
      LIST_KEY,
    );
    expect(list?.notifications.every((n) => n.isRead)).toBe(true);
    // The already-read row keeps its original readAt (the `n.isRead ? n : ...` guard).
    expect(list?.notifications[1]?.readAt).toBe("2026-05-30T00:00:00Z");
    expect(qc.getQueryData<number>(COUNT_KEY)).toBe(0);
    expect(mockRpc).toHaveBeenCalledWith("mark_all_notifications_read");
  });

  it("rolls back the list and unread count when the RPC errors", async () => {
    mockRpc.mockResolvedValue({ error: { message: "rpc failed" } });
    const qc = seededClient();
    const { result } = renderHook(() => useMarkAllRead(), { wrapper: wrapperFor(qc) });

    result.current.mutate();

    await waitFor(() => expect(result.current.isError).toBe(true));

    const list = qc.getQueryData<{ notifications: { id: number; isRead: boolean }[] }>(LIST_KEY);
    // Original states restored: row 1 unread again, row 2 still read.
    expect(list?.notifications.find((n) => n.id === 1)?.isRead).toBe(false);
    expect(list?.notifications.find((n) => n.id === 2)?.isRead).toBe(true);
    expect(qc.getQueryData<number>(COUNT_KEY)).toBe(1);
  });

  it("invalidates notification queries on settle (success)", async () => {
    mockRpc.mockResolvedValue({ error: null });
    const qc = seededClient();
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useMarkAllRead(), { wrapper: wrapperFor(qc) });

    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: notificationKeys.all });
  });
});
