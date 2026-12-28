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

import { LiveUpdates } from "../src/index";

const PROFILES_CHANGED = { event: "table_changed", payload: { table: "profiles" } };

function fireAuthEvent(event: string) {
  ((globalThis as Record<string, unknown>).__fireAuthEvent as (event: string) => void)(event);
}

const handlerOf = (kind: string) =>
  mockOn.mock.calls.find((call) => call[0] === kind)?.[2] as (message: object) => void;
const profilesChanged = () => handlerOf("broadcast")(PROFILES_CHANGED);
const serverConfirms = () => handlerOf("system")({ extension: "system", status: "ok" });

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

describe("the App Role in the session, after a notice about profiles (ADR-0129)", () => {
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

  async function startWithNotice(onError?: (error: Error) => void) {
    const { Wrapper, queryClient } = makeWrapper(onError);
    renderHook(() => LiveUpdates(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockOn).toHaveBeenCalled());

    profilesChanged();

    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalledWith("get_my_profile"));
    await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(1));
    return queryClient;
  }

  it("does NOT refresh the session on a non-role field change (anti-loop)", async () => {
    mockRpc.mockResolvedValue({ data: rawProfile("standard"), error: null });

    await startWithNotice();

    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it("refreshes the session exactly once when app_role differs from the claim", async () => {
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });

    await startWithNotice();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
  });

  it("treats an absent claim as differing (heals a pre-hook token, bounded to one refresh)", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
    mockRpc.mockResolvedValue({ data: rawProfile("standard"), error: null });

    await startWithNotice();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
  });

  it("reports a role refresh that Supabase answers with an error", async () => {
    const onError = vi.fn();
    const failure = new Error("refresh token revoked");
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockResolvedValue({ data: {}, error: failure });

    await startWithNotice(onError);

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError.mock.calls[0]?.[0]).toBe(failure);
  });

  it("reports it also when the cache was emptied while Supabase answered", async () => {
    const onError = vi.fn();
    const failure = new Error("refresh token revoked");
    let answer: (reply: object) => void = () => {};
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const queryClient = await startWithNotice(onError);
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledOnce());
    queryClient.clear();
    answer({ data: {}, error: failure });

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

    await startWithNotice(onError);

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onError).not.toHaveBeenCalled();
  });

  it("tries again on the next profile change after a refresh failed", async () => {
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockResolvedValue({ data: {}, error: new Error("offline") });

    await startWithNotice();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
    profilesChanged();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(2));
  });

  it("asks for a new session once when the claim never catches up, even across reconnections", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
    mockRpc.mockResolvedValue({ data: rawProfile("standard"), error: null });

    await startWithNotice();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));

    const emitStatus = mockSubscribe.mock.calls[0]?.[0] as (status: string) => void;
    emitStatus("CHANNEL_ERROR");
    emitStatus("SUBSCRIBED");
    serverConfirms();
    await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(2));

    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["returns an error", () => Promise.resolve({ data: {}, error: { message: "offline" } })],
    ["throws", () => Promise.reject(new Error("offline"))],
  ])("asks for a new session again when the last request %s", async (_outcome, fail) => {
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    mockRefreshSession.mockImplementationOnce(fail);

    await startWithNotice();
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    profilesChanged();

    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledTimes(2));
  });

  it("asks again for a role it already requested once the claim had caught up", async () => {
    const claimRole = (appRole: string) =>
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123", app_role: appRole } } });
    const profileUpdated = async (getClaimsCalls: number) => {
      profilesChanged();
      await vi.waitFor(() => expect(mockGetClaims).toHaveBeenCalledTimes(getClaimsCalls));
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    mockRpc.mockResolvedValue({ data: rawProfile("admin"), error: null });
    await startWithNotice();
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
    renderHook(() => LiveUpdates(), { wrapper: Wrapper });
    await vi.waitFor(() => expect(mockOn).toHaveBeenCalled());

    profilesChanged();

    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalledWith("get_my_profile"));
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });
});
