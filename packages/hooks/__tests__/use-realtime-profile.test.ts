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
  mockGetSession,
  mockRefreshSession,
  mockRpc,
  mockMyActor,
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
  const mockGetSession = vi.fn();
  const mockRefreshSession = vi.fn().mockResolvedValue({ data: {}, error: null });
  const mockMyActor = vi.fn();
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
    mockGetSession,
    mockRefreshSession,
    mockRpc,
    mockMyActor,
  };
});

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
    rpc: (name: string) => (name === "get_my_actor_id" ? mockMyActor() : mockRpc(name)),
    auth: {
      getClaims: mockGetClaims,
      onAuthStateChange: mockOnAuthStateChange,
      getSession: mockGetSession,
      refreshSession: mockRefreshSession,
    },
  })),
}));

import { useRealtimeProfile } from "../src/use-realtime-profile";

function fireAuthEvent(event: string) {
  ((globalThis as Record<string, unknown>).__fireAuthEvent as (event: string) => void)(event);
}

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

describe("useRealtimeProfile — connection lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMyActor.mockResolvedValue({ data: "user-123" });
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

  it("moves to the channel of another user who signs in without a sign-out", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(1));
    const firstChannel = mockChannel.mock.results[0]?.value;

    const fireEvent = (globalThis as Record<string, unknown>).__fireAuthEvent as
      ((event: string) => void) | undefined;
    expect(fireEvent).toBeDefined();
    mockMyActor.mockResolvedValue({ data: "user-456" });
    fireEvent!("SIGNED_IN");

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledTimes(2));

    expect(mockRemoveChannel).toHaveBeenCalledWith(firstChannel);
    expect(mockChannel).toHaveBeenLastCalledWith("user:user-456:profile", {
      config: { private: true },
    });
  });

  it("does not refetch when the first connection of another user replaces the previous one", async () => {
    const { Wrapper, queryClient } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockSubscribe).toHaveBeenCalledOnce());
    const emitStatus = (connection: number, status: string) =>
      mockSubscribe.mock.calls[connection]?.[0](status);
    emitStatus(0, "SUBSCRIBED");
    mockRemoveChannel.mockImplementationOnce(() => emitStatus(0, "CLOSED"));

    mockMyActor.mockResolvedValue({ data: "user-456" });
    fireAuthEvent("SIGNED_IN");
    await vi.waitFor(() => expect(mockSubscribe).toHaveBeenCalledTimes(2));
    emitStatus(1, "SUBSCRIBED");

    expect(invalidate).not.toHaveBeenCalled();
  });

  it.each(["unmount", "sign-out"])(
    "opens no channel when the user id arrives after %s",
    async (ending) => {
      let resolveClaims: (value: unknown) => void = () => {};
      mockMyActor.mockReturnValue(new Promise((resolve) => (resolveClaims = resolve)));
      const { Wrapper } = makeWrapper();
      const { unmount } = renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

      if (ending === "unmount") unmount();
      else fireAuthEvent("SIGNED_OUT");
      resolveClaims({ data: "user-123" });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(mockChannel).not.toHaveBeenCalled();
    },
  );

  it("keeps the channel open when the same user regains focus", async () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalledOnce());

    const fireEvent = (globalThis as Record<string, unknown>).__fireAuthEvent as (
      event: string,
    ) => void;
    fireEvent("SIGNED_IN");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mockMyActor).toHaveBeenCalledTimes(2);
    expect(mockChannel).toHaveBeenCalledOnce();
  });

  it("rechecks a cached profile when the refreshed session loses its actor", async () => {
    const { Wrapper, queryClient } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockSubscribe).toHaveBeenCalledOnce());
    mockSubscribe.mock.calls[0]?.[0]?.("SUBSCRIBED");
    mockMyActor.mockResolvedValueOnce({ data: null, error: null });
    fireAuthEvent("TOKEN_REFRESHED");
    await vi.waitFor(() => expect(mockRemoveChannel).toHaveBeenCalledOnce());
    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("keeps the current channel during a temporary actor lookup failure and retries", async () => {
    const { Wrapper, queryClient } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockSubscribe).toHaveBeenCalledOnce());
    mockSubscribe.mock.calls[0]?.[0]?.("SUBSCRIBED");

    const unavailable = { data: null, error: { code: "PGRST000" } };
    mockMyActor.mockResolvedValueOnce(unavailable).mockResolvedValueOnce(unavailable);
    fireAuthEvent("TOKEN_REFRESHED");
    await vi.waitFor(() => expect(mockMyActor).toHaveBeenCalledTimes(2));
    expect(mockRemoveChannel).not.toHaveBeenCalled();

    await vi.waitFor(() => expect(mockMyActor).toHaveBeenCalledTimes(4), { timeout: 3_800 });
    expect(mockChannel).toHaveBeenCalledOnce();
    expect(mockRemoveChannel).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("refetches the profile once when the connection drops and comes back", async () => {
    const { Wrapper, queryClient } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockSubscribe).toHaveBeenCalled());
    const emitStatus = (status: string) => mockSubscribe.mock.calls[0]?.[0]?.(status);

    emitStatus("SUBSCRIBED");
    expect(invalidate).not.toHaveBeenCalled();

    emitStatus("CHANNEL_ERROR");
    fireAuthEvent("SIGNED_IN");
    await vi.waitFor(() => expect(mockMyActor).toHaveBeenCalledTimes(2));
    expect(invalidate).not.toHaveBeenCalled();

    emitStatus("SUBSCRIBED");
    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("removes channel and unsubscribes auth listener on unmount", async () => {
    const { Wrapper } = makeWrapper();
    const { unmount } = renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });

    await vi.waitFor(() => expect(mockChannel).toHaveBeenCalled());

    const unsubscribeSpy =
      mockOnAuthStateChange.mock.results[0]?.value.data.subscription.unsubscribe;
    unmount();

    expect(unsubscribeSpy).toHaveBeenCalled();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });
});

describe("useRealtimeProfile — app_role claim sync on profile_updated (ADR-0129)", () => {
  const rawProfile = (appRole: "admin" | "standard") => ({
    id: "user-123",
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
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockMyActor.mockResolvedValue({ data: "user-123" });
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => cb(event, null);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: "user-123", app_role: "standard" } },
    });
    mockGetSession.mockResolvedValue({ data: { session: {} }, error: null });
    mockRefreshSession.mockResolvedValue({ data: {}, error: null });
  });

  async function fireProfileUpdated(onError?: (error: Error) => void) {
    const { Wrapper } = makeWrapper(onError);
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockOn).toHaveBeenCalled());

    const broadcastCall = mockOn.mock.calls.find((call) => call[0] === "broadcast");
    expect(broadcastCall).toBeDefined();
    const handler = broadcastCall![2] as (message: { event: string }) => void;
    handler({ event: "profile_updated" });

    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalledWith("get_my_profile"));
    await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(1));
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
    expect(onError.mock.calls[0]?.[0]).toBe(failure);
  });

  it("does not report the refresh that fails because the person signed out", async () => {
    const onError = vi.fn();
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockImplementation(async () => {
      fireAuthEvent("SIGNED_OUT");
      mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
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
    mockOn.mock.calls[0]?.[2]({ event: "profile_updated" });

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(2));
  });

  it("asks for a new session once when the claim never catches up, even across reconnections", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
    mockRpc.mockResolvedValue({ data: rawProfile("standard"), error: null });

    await fireProfileUpdated();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));

    const emitStatus = mockSubscribe.mock.calls[0]?.[0] as (status: string) => void;
    emitStatus("CHANNEL_ERROR");
    emitStatus("SUBSCRIBED");
    await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(2));

    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["returns an error", () => Promise.resolve({ data: {}, error: { message: "offline" } })],
    ["throws", () => Promise.reject(new Error("offline"))],
  ])("asks for a new session again when the last request %s", async (_outcome, fail) => {
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockImplementationOnce(fail);

    await fireProfileUpdated();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    mockOn.mock.calls[0]?.[2]({ event: "profile_updated" });

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(2));
  });

  it("asks again for a role it already requested once the claim had caught up", async () => {
    const claimRole = (appRole: string) =>
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123", app_role: appRole } } });
    const profileUpdated = async (getClaimsCalls: number) => {
      mockOn.mock.calls[0]?.[2]({ event: "profile_updated" });
      await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(getClaimsCalls));
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    await fireProfileUpdated();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));

    claimRole("admin");
    await profileUpdated(2);
    claimRole("standard");
    await profileUpdated(3);

    expect(mockRefreshSession).toHaveBeenCalledTimes(2);
  });

  it("does not throw and skips the refresh when the profile fetch fails (claim is an optimization)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom", code: "XX000" } });

    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeProfile(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockOn).toHaveBeenCalled());

    const broadcastCall = mockOn.mock.calls.find((call) => call[0] === "broadcast");
    const handler = broadcastCall![2] as (message: { event: string }) => void;
    handler({ event: "profile_updated" });

    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalledWith("get_my_profile"));
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });
});
