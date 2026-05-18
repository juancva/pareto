/**
 * Unit tests for useRealtimeProfile.
 * P1 — realtime re-subscribe on TOKEN_REFRESHED is critical for mobile users
 * who background the app and return to stale data (Finding #2).
 *
 * Mock strategy: mock @pareto/db to capture the onAuthStateChange listener
 * and verify that TOKEN_REFRESHED triggers removeChannel + new subscribe.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// Mocks must be hoisted before imports.
const { mockRemoveChannel, mockChannel, mockSubscribe, mockOnAuthStateChange, mockGetClaims } =
  vi.hoisted(() => {
    const mockSubscribe = vi.fn().mockReturnThis();
    const mockOn = vi.fn().mockReturnThis();
    const mockChannel = vi.fn(() => ({ on: mockOn, subscribe: mockSubscribe }));
    const mockRemoveChannel = vi.fn();
    let _authListener: ((event: string, session: unknown) => void) | null = null;
    const mockOnAuthStateChange = vi.fn((cb: (event: string, session: unknown) => void) => {
      _authListener = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const mockGetClaims = vi.fn().mockResolvedValue({
      data: { claims: { sub: "user-123" } },
    });

    // Expose a helper to fire the listener in tests
    (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => {
      if (_authListener) _authListener(event, null);
    };

    return { mockRemoveChannel, mockChannel, mockSubscribe, mockOnAuthStateChange, mockGetClaims };
  });

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
    auth: {
      getClaims: mockGetClaims,
      onAuthStateChange: mockOnAuthStateChange,
    },
  })),
}));

// Import after mock setup
import { useRealtimeProfile } from "../src/use-realtime-profile";

function makeWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

describe("useRealtimeProfile — TOKEN_REFRESHED re-subscribe (Finding #2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset auth listener between tests
    (globalThis as Record<string, unknown>).__fireAuthEvent = undefined;
    // Re-wire listener capture in the mock
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => cb(event, null);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
  });

  it("subscribes to a channel on mount", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    // Wait for async getClaims to resolve
    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalled());
    expect(mockChannel).toHaveBeenCalledWith("user:user-123:profile", { config: { private: true } });
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it("removes and recreates channel on TOKEN_REFRESHED", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    // Wait for initial subscription
    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));
    const firstChannel = mockChannel.mock.results[0].value;

    // Fire TOKEN_REFRESHED
    const fireEvent = (globalThis as Record<string, unknown>).__fireAuthEvent as
      | ((event: string) => void)
      | undefined;
    expect(fireEvent).toBeDefined();
    fireEvent!("TOKEN_REFRESHED");

    // Wait for re-subscribe (getClaims is async so we need to await)
    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(2));

    // Old channel should have been removed
    expect(mockRemoveChannel).toHaveBeenCalledWith(firstChannel);
    // New channel created
    expect(mockChannel).toHaveBeenCalledTimes(2);
  });

  it("removes channel and unsubscribes auth listener on unmount", async () => {
    const { Wrapper } = makeWrapper();
    const { unmount } = renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalled());

    const unsubscribeSpy = mockOnAuthStateChange.mock.results[0].value.data.subscription.unsubscribe;
    unmount();

    expect(unsubscribeSpy).toHaveBeenCalled();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });
});
