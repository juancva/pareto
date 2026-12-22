import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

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

import { useRealtimeProfile } from "../src/use-realtime-profile";

function makeWrapper(onError?: (error: Error) => void) {
  const queryCache = new QueryCache({ onError });
  const queryClient = new QueryClient({
    queryCache,
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

describe("useRealtimeProfile — TOKEN_REFRESHED re-subscribe (Finding #2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as Record<string, unknown>).__fireAuthEvent = undefined;
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => cb(event, null);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
  });

  it("subscribes to a channel on mount", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalled());
    expect(mockChannel).toHaveBeenCalledWith("user:user-123:profile", {
      config: { private: true },
    });
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it("removes and recreates channel on TOKEN_REFRESHED", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));
    const firstChannel = mockChannel.mock.results[0].value;

    const fireEvent = (globalThis as Record<string, unknown>).__fireAuthEvent as
      ((event: string) => void) | undefined;
    expect(fireEvent).toBeDefined();
    fireEvent!("TOKEN_REFRESHED");

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(2));

    expect(mockRemoveChannel).toHaveBeenCalledWith(firstChannel);
    expect(mockChannel).toHaveBeenCalledTimes(2);
  });

  it("removes channel and unsubscribes auth listener on unmount", async () => {
    const { Wrapper } = makeWrapper();
    const { unmount } = renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalled());

    const unsubscribeSpy =
      mockOnAuthStateChange.mock.results[0].value.data.subscription.unsubscribe;
    unmount();

    expect(unsubscribeSpy).toHaveBeenCalled();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });
});

describe("useRealtimeProfile — app_role claim sync on profile_updated (ADR-0129)", () => {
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

  async function fireProfileUpdated(onError?: (error: Error) => void) {
    const { Wrapper } = makeWrapper(onError);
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

  it("reports a role refresh that Supabase answers with an error", async () => {
    const onError = vi.fn();
    const failure = new Error("refresh token revoked");
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockResolvedValue({ data: {}, error: failure });

    await fireProfileUpdated(onError);

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError.mock.calls[0][0]).toBe(failure);
  });

  it("does not report the refresh that fails because the person signed out", async () => {
    const onError = vi.fn();
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockImplementation(async () => {
      const fire = (globalThis as Record<string, unknown>).__fireAuthEvent as (e: string) => void;
      fire("SIGNED_OUT");
      return { data: {}, error: new Error("Auth session missing!") };
    });

    await fireProfileUpdated(onError);

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onError).not.toHaveBeenCalled();
  });

  it("tries again on the next profile change after a refresh failed", async () => {
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockResolvedValue({ data: {}, error: new Error("offline") });

    await fireProfileUpdated();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
    const handler = mockOn.mock.calls.find((call) => call[0] === "broadcast")![2] as () => void;
    handler();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(2));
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
