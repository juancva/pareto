/**
 * Unit tests for useRealtimeNotifications (the ref-counted realtime subscription
 * shared by useNotifications and useUnreadCount).
 * P1 — a regression here silently stops notification delivery ~1h after login
 * (the exact bug iter-6 Wave 3 fixed: missing TOKEN_REFRESHED rebuild).
 *
 * Covers: channel install on first mount, ref-count (second consumer does NOT
 * open a second channel), SIGNED_OUT teardown, TOKEN_REFRESHED + SIGNED_IN
 * rebuild, last-consumer-unmount cleanup, and invalidate on a postgres change.
 *
 * Mock strategy mirrors use-realtime-profile.test.ts: mock @pareto/db to capture
 * the onAuthStateChange listener (fired via __fireAuthEvent) and the postgres_changes
 * handler (fired via __firePostgresChange).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRemoveChannel, mockChannel, mockSubscribe, mockOnAuthStateChange, mockGetClaims } =
  vi.hoisted(() => {
    let _pgHandler: (() => void) | null = null;
    const mockSubscribe = vi.fn().mockReturnThis();
    const mockOn = vi.fn((_event: string, _filter: unknown, handler: () => void) => {
      _pgHandler = handler;
      return { subscribe: mockSubscribe };
    });
    const mockChannel = vi.fn(() => ({ on: mockOn }));
    const mockRemoveChannel = vi.fn();
    let _authListener: ((event: string, session: unknown) => void) | null = null;
    const mockOnAuthStateChange = vi.fn((cb: (event: string, session: unknown) => void) => {
      _authListener = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const mockGetClaims = vi.fn().mockResolvedValue({ data: { claims: { sub: "user-123" } } });

    (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => {
      if (_authListener) _authListener(event, null);
    };
    (globalThis as Record<string, unknown>).__firePostgresChange = () => {
      if (_pgHandler) _pgHandler();
    };

    return { mockRemoveChannel, mockChannel, mockSubscribe, mockOnAuthStateChange, mockGetClaims };
  });

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
    rpc: vi.fn(),
    auth: { getClaims: mockGetClaims, onAuthStateChange: mockOnAuthStateChange },
  })),
}));

vi.mock("@pareto/db/errors", () => ({ toAppError: vi.fn((e) => e) }));

import { useRealtimeNotifications } from "../src/use-notifications";
import { notificationKeys } from "../src/query-keys/notifications";

const fireAuth = (event: string) =>
  (globalThis as unknown as { __fireAuthEvent: (e: string) => void }).__fireAuthEvent(event);
const firePostgres = () =>
  (globalThis as unknown as { __firePostgresChange: () => void }).__firePostgresChange();

function makeWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { queryClient, Wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
});

describe("useRealtimeNotifications", () => {
  it("installs a per-user channel on first mount", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeNotifications(), { wrapper: Wrapper });

    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));
    expect(mockChannel).toHaveBeenCalledWith("user-notifications:user-123");
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
  });

  it("ref-counts: a second consumer on the same QueryClient does not open a second channel", async () => {
    const { Wrapper } = makeWrapper();
    // Two consumers sharing one QueryClient (the panel + the bell).
    renderHook(
      () => {
        useRealtimeNotifications();
        useRealtimeNotifications();
      },
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));
  });

  it("invalidates notification queries when a postgres change arrives", async () => {
    const { queryClient, Wrapper } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    renderHook(() => useRealtimeNotifications(), { wrapper: Wrapper });

    await waitFor(() => expect(mockSubscribe).toHaveBeenCalled());
    firePostgres();

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: notificationKeys.all });
  });

  it("tears down the channel on SIGNED_OUT", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeNotifications(), { wrapper: Wrapper });
    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));

    fireAuth("SIGNED_OUT");

    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
  });

  it("rebuilds the channel on TOKEN_REFRESHED", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeNotifications(), { wrapper: Wrapper });
    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));

    fireAuth("TOKEN_REFRESHED");

    // Old channel removed, a fresh one created.
    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(2));
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it("rebuilds the channel on SIGNED_IN (cross-tab re-auth)", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeNotifications(), { wrapper: Wrapper });
    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));

    fireAuth("SIGNED_IN");

    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(2));
  });

  it("tears down on last-consumer unmount", async () => {
    const { Wrapper } = makeWrapper();
    const { unmount } = renderHook(() => useRealtimeNotifications(), { wrapper: Wrapper });
    await waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));

    unmount();

    expect(mockRemoveChannel).toHaveBeenCalled();
  });
});
