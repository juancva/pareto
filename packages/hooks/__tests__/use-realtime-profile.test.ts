/**
 * Unit tests for useRealtimeProfile.
 * P1 — realtime re-subscribe on TOKEN_REFRESHED is critical for mobile users
 * who background the app and return to stale data (Finding #2).
 *
 * Mock strategy: mock @repo/db to capture the onAuthStateChange listener
 * and verify that TOKEN_REFRESHED triggers removeChannel + new subscribe.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// Mocks must be hoisted before imports.
const {
  mockRemoveChannel,
  mockChannel,
  mockOn,
  mockSubscribe,
  mockOnAuthStateChange,
  mockGetClaims,
  mockRefreshSession,
  mockRpc,
} = vi.hoisted(() => {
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
  const mockRefreshSession = vi.fn().mockResolvedValue({ data: {}, error: null });
  const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });

  // Expose a helper to fire the listener in tests
  (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => {
    if (_authListener) _authListener(event, null);
  };

  return {
    mockRemoveChannel,
    mockChannel,
    mockOn,
    mockSubscribe,
    mockOnAuthStateChange,
    mockGetClaims,
    mockRefreshSession,
    mockRpc,
  };
});

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
    rpc: mockRpc,
    auth: {
      getClaims: mockGetClaims,
      onAuthStateChange: mockOnAuthStateChange,
      refreshSession: mockRefreshSession,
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

describe("useRealtimeProfile — app_role claim sync on profile_updated (ADR-0129)", () => {
  // Raw shape returned by the get_my_profile RPC (must pass isProfileRaw).
  // avatar_url stays null so toProfile never touches the storage API.
  const rawProfile = (appRole: "admin" | "standard") => ({
    id: "user-123",
    organization_id: null,
    organization_name: null,
    email: "user@example.com",
    first_name: null,
    last_name: null,
    avatar_url: null,
    timezone: null,
    theme_preference: "light",
    app_role: appRole,
    is_active: true,
    deactivated_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    org_role: "member",
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => cb(event, null);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: "user-123", app_role: "standard" } },
    });
    mockRefreshSession.mockResolvedValue({ data: {}, error: null });
  });

  /** Mounts the hook, waits for the subscription, fires the broadcast handler,
   *  and waits for the claim comparison to settle (getClaims: 1x setup + 1x sync). */
  async function fireProfileUpdated() {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockOn).toHaveBeenCalled());

    const broadcastCall = mockOn.mock.calls.find((call) => call[0] === "broadcast");
    expect(broadcastCall).toBeDefined();
    const handler = broadcastCall![2] as () => void;
    handler();

    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalledWith("get_my_profile"));
    await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(2));
  }

  it("does NOT refresh the session on a non-role field change (anti-loop)", async () => {
    mockRpc.mockResolvedValue({ data: rawProfile("standard"), error: null });

    await fireProfileUpdated();

    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it("refreshes the session exactly once when app_role differs from the claim", async () => {
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });

    await fireProfileUpdated();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
  });

  it("treats an absent claim as differing (heals a pre-hook token, bounded to one refresh)", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
    mockRpc.mockResolvedValue({ data: rawProfile("standard"), error: null });

    await fireProfileUpdated();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
  });

  it("does not throw and skips the refresh when the profile fetch fails (claim is an optimization)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom", code: "XX000" } });

    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockOn).toHaveBeenCalled());

    const broadcastCall = mockOn.mock.calls.find((call) => call[0] === "broadcast");
    const handler = broadcastCall![2] as () => void;
    handler();

    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalledWith("get_my_profile"));
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });
});
