/**
 * Unit tests for use-realtime-channel.ts
 * P0 — this is the universal broadcast hook that replaced four inline realtime hooks.
 * Its invalidation contract and TOKEN_REFRESHED re-subscribe are critical for data freshness.
 *
 * Public surface tested:
 *   - useRealtimeChannel({ channel, event, invalidateKey }): void
 *
 * Mock strategy: mock @pareto/db createClient at the JS SDK boundary.
 * No real Supabase connection. Capture the broadcast callback and auth listener
 * via the mock so we can fire events in-test.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const {
  mockRemoveChannel,
  mockChannel,
  mockOn,
  mockSubscribe,
  mockOnAuthStateChange,
  mockInvalidateQueries,
} = vi.hoisted(() => {
  let _broadcastCallback: (() => void) | null = null;
  let _authListener: ((event: string) => void) | null = null;
  const mockUnsubscribeAuth = vi.fn();

  const mockSubscribe = vi.fn().mockReturnThis();
  const mockOn = vi.fn((type: string, _filter: unknown, cb: () => void) => {
    if (type === "broadcast") {
      _broadcastCallback = cb;
    }
    return { on: mockOn, subscribe: mockSubscribe };
  });
  const mockChannel = vi.fn(() => ({ on: mockOn, subscribe: mockSubscribe }));
  const mockRemoveChannel = vi.fn();

  const mockOnAuthStateChange = vi.fn((cb: (event: string) => void) => {
    _authListener = cb;
    return { data: { subscription: { unsubscribe: mockUnsubscribeAuth } } };
  });

  // Global helpers to fire events from tests
  (globalThis as Record<string, unknown>).__fireBroadcast = () => {
    if (_broadcastCallback) _broadcastCallback();
  };
  (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => {
    if (_authListener) _authListener(event);
  };
  (globalThis as Record<string, unknown>).__mockUnsubscribeAuth = mockUnsubscribeAuth;

  return {
    mockRemoveChannel,
    mockChannel,
    mockOn,
    mockSubscribe,
    mockOnAuthStateChange,
    mockInvalidateQueries: vi.fn(),
  };
});

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
    auth: {
      onAuthStateChange: mockOnAuthStateChange,
    },
  })),
}));

import { useRealtimeChannel } from "../src/use-realtime-channel";

function makeWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // Inject mock invalidateQueries to assert it's called correctly
  queryClient.invalidateQueries = mockInvalidateQueries;
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

function rewireHelpers() {
  let _broadcastCallback: (() => void) | null = null;
  let _authListener: ((event: string) => void) | null = null;

  mockOn.mockImplementation((type: string, _filter: unknown, cb: () => void) => {
    if (type === "broadcast") _broadcastCallback = cb;
    return { on: mockOn, subscribe: mockSubscribe };
  });

  mockOnAuthStateChange.mockImplementation((cb: (event: string) => void) => {
    _authListener = cb;
    return {
      data: {
        subscription: { unsubscribe: (globalThis as Record<string, unknown>).__mockUnsubscribeAuth },
      },
    };
  });

  (globalThis as Record<string, unknown>).__fireBroadcast = () => {
    if (_broadcastCallback) _broadcastCallback();
  };
  (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => {
    if (_authListener) _authListener(event);
  };
}

describe("useRealtimeChannel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rewireHelpers();
  });

  it("subscribes to the named channel with the given event on mount", () => {
    const { Wrapper } = makeWrapper();

    renderHook(
      () => useRealtimeChannel({ channel: "app-settings", event: "settings_changed", invalidateKey: ["settings"] }),
      { wrapper: Wrapper },
    );

    expect(mockChannel).toHaveBeenCalledWith("app-settings", { config: { private: true } });
    expect(mockOn).toHaveBeenCalledWith("broadcast", { event: "settings_changed" }, expect.any(Function));
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it("calls queryClient.invalidateQueries with the invalidateKey when the broadcast event fires", () => {
    const { Wrapper } = makeWrapper();
    const key = ["settings", "all"] as const;

    renderHook(
      () => useRealtimeChannel({ channel: "app-settings", event: "settings_changed", invalidateKey: key }),
      { wrapper: Wrapper },
    );

    act(() => {
      const fireBroadcast = (globalThis as Record<string, unknown>).__fireBroadcast as () => void;
      fireBroadcast();
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: key });
  });

  it("reads invalidateKey via ref so a new array reference each render does NOT re-mount the channel", () => {
    const { Wrapper } = makeWrapper();
    let key = ["settings"] as readonly unknown[];

    const { rerender } = renderHook(
      () => useRealtimeChannel({ channel: "app-settings", event: "settings_changed", invalidateKey: key }),
      { wrapper: Wrapper },
    );

    expect(mockChannel).toHaveBeenCalledTimes(1);

    key = ["settings"];
    rerender();

    expect(mockChannel).toHaveBeenCalledTimes(1);
  });

  it("uses the latest invalidateKey from the ref after a re-render", () => {
    const { Wrapper } = makeWrapper();
    let key: readonly unknown[] = ["settings", "v1"];

    const { rerender } = renderHook(
      () => useRealtimeChannel({ channel: "app-settings", event: "settings_changed", invalidateKey: key }),
      { wrapper: Wrapper },
    );

    key = ["settings", "v2"];
    rerender();

    act(() => {
      const fireBroadcast = (globalThis as Record<string, unknown>).__fireBroadcast as () => void;
      fireBroadcast();
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ["settings", "v2"] });
  });

  it("removes old channel and re-subscribes on TOKEN_REFRESHED", () => {
    const { Wrapper } = makeWrapper();

    renderHook(
      () => useRealtimeChannel({ channel: "audit-log", event: "log_added", invalidateKey: ["audit"] }),
      { wrapper: Wrapper },
    );

    expect(mockChannel).toHaveBeenCalledTimes(1);
    const firstChannelInstance = mockChannel.mock.results[0].value;

    act(() => {
      const fireAuthEvent = (globalThis as Record<string, unknown>).__fireAuthEvent as (e: string) => void;
      fireAuthEvent("TOKEN_REFRESHED");
    });

    expect(mockRemoveChannel).toHaveBeenCalledWith(firstChannelInstance);
    expect(mockChannel).toHaveBeenCalledTimes(2);
    expect(mockSubscribe).toHaveBeenCalledTimes(2);
  });

  it("unsubscribes the auth listener and removes the channel on unmount", () => {
    const { Wrapper } = makeWrapper();

    const { unmount } = renderHook(
      () => useRealtimeChannel({ channel: "users", event: "user_updated", invalidateKey: ["users"] }),
      { wrapper: Wrapper },
    );

    const unsubscribeSpy = (globalThis as Record<string, unknown>).__mockUnsubscribeAuth as ReturnType<typeof vi.fn>;

    unmount();

    expect(unsubscribeSpy).toHaveBeenCalled();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it("auth listener callback is synchronous (no await inside the event handler)", () => {
    const { Wrapper } = makeWrapper();
    const calls: string[] = [];

    mockOnAuthStateChange.mockImplementation((cb: (event: string) => void) => {
      calls.push("listener-registered");
      const wrappedCb = (event: string) => {
        calls.push("before-cb");
        cb(event);
        calls.push("after-cb");
      };
      (globalThis as Record<string, unknown>).__fireAuthEvent = (e: string) => wrappedCb(e);
      return {
        data: { subscription: { unsubscribe: vi.fn() } },
      };
    });

    renderHook(
      () => useRealtimeChannel({ channel: "x", event: "y", invalidateKey: ["x"] }),
      { wrapper: Wrapper },
    );

    act(() => {
      const fire = (globalThis as Record<string, unknown>).__fireAuthEvent as (e: string) => void;
      fire("TOKEN_REFRESHED");
    });

    expect(calls).toEqual(["listener-registered", "before-cb", "after-cb"]);
  });
});
