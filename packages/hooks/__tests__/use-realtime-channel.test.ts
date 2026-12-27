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
  mockUnsubscribeAuth,
} = vi.hoisted(() => {
  let _broadcastCallback: ((message: { event: string }) => void) | null = null;
  let _authListener: ((event: string) => void) | null = null;
  const mockUnsubscribeAuth = vi.fn();

  const mockSubscribe = vi.fn().mockReturnThis();
  const mockOn = vi.fn(
    (type: string, _filter: unknown, cb: (message: { event: string }) => void) => {
      if (type === "broadcast") {
        _broadcastCallback = cb;
      }
      return { on: mockOn, subscribe: mockSubscribe };
    },
  );
  const mockChannel = vi.fn(() => ({ on: mockOn, subscribe: mockSubscribe }));
  const mockRemoveChannel = vi.fn();

  const mockOnAuthStateChange = vi.fn((cb: (event: string) => void) => {
    _authListener = cb;
    return { data: { subscription: { unsubscribe: mockUnsubscribeAuth } } };
  });

  (globalThis as Record<string, unknown>).__fireBroadcast = (event = "settings_changed") => {
    if (_broadcastCallback) _broadcastCallback({ event });
  };
  (globalThis as Record<string, unknown>).__fireAuthEvent = (event: string) => {
    if (_authListener) _authListener(event);
  };

  return {
    mockRemoveChannel,
    mockChannel,
    mockOn,
    mockSubscribe,
    mockOnAuthStateChange,
    mockInvalidateQueries: vi.fn(),
    mockUnsubscribeAuth,
  };
});

vi.mock("@repo/db", () => ({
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
  queryClient.invalidateQueries = mockInvalidateQueries;
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

function rewireHelpers() {
  let _broadcastCallback: ((message: { event: string }) => void) | null = null;
  let _authListener: ((event: string) => void) | null = null;

  mockOn.mockImplementation(
    (type: string, _filter: unknown, cb: (message: { event: string }) => void) => {
      if (type === "broadcast") _broadcastCallback = cb;
      return { on: mockOn, subscribe: mockSubscribe };
    },
  );

  mockOnAuthStateChange.mockImplementation((cb: (event: string) => void) => {
    _authListener = cb;
    return {
      data: {
        subscription: {
          unsubscribe: mockUnsubscribeAuth,
        },
      },
    };
  });

  (globalThis as Record<string, unknown>).__fireBroadcast = (event = "settings_changed") => {
    if (_broadcastCallback) _broadcastCallback({ event });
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

  it("subscribes to the named private channel on mount", () => {
    const { Wrapper } = makeWrapper();

    renderHook(
      () =>
        useRealtimeChannel({
          channel: "app-settings",
          event: "settings_changed",
          invalidateKey: ["settings"],
        }),
      { wrapper: Wrapper },
    );

    expect(mockChannel).toHaveBeenCalledWith("app-settings", { config: { private: true } });
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it("calls queryClient.invalidateQueries with the invalidateKey when the broadcast event fires", () => {
    const { Wrapper } = makeWrapper();
    const key = ["settings", "all"] as const;

    renderHook(
      () =>
        useRealtimeChannel({
          channel: "app-settings",
          event: "settings_changed",
          invalidateKey: key,
        }),
      { wrapper: Wrapper },
    );

    act(() => {
      const fireBroadcast = (globalThis as Record<string, unknown>).__fireBroadcast as () => void;
      fireBroadcast();
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: key });
  });

  it("ignores other events on the same channel", () => {
    const { Wrapper } = makeWrapper();
    renderHook(
      () => useRealtimeChannel({ channel: "users", event: "changed", invalidateKey: ["users"] }),
      { wrapper: Wrapper },
    );

    const fireBroadcast = (globalThis as Record<string, unknown>).__fireBroadcast as (
      event: string,
    ) => void;
    fireBroadcast("other_event");

    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });

  it("shares one connection per channel and refetches every subscriber after a drop", () => {
    const { Wrapper } = makeWrapper();
    const useKey = (key: string) =>
      useRealtimeChannel({ channel: "settings", event: "changed", invalidateKey: [key] });
    const first = renderHook(() => useKey("first"), { wrapper: Wrapper });
    const second = renderHook(() => useKey("second"), { wrapper: Wrapper });
    expect(mockChannel).toHaveBeenCalledOnce();

    const emitStatus = mockSubscribe.mock.calls[0]?.[0] as (status: string) => void;
    emitStatus("SUBSCRIBED");
    emitStatus("CHANNEL_ERROR");
    emitStatus("SUBSCRIBED");
    expect(mockInvalidateQueries.mock.calls).toEqual([
      [{ queryKey: ["first"] }],
      [{ queryKey: ["second"] }],
    ]);

    first.unmount();
    expect(mockRemoveChannel).not.toHaveBeenCalled();
    second.unmount();
    expect(mockRemoveChannel).toHaveBeenCalledOnce();
  });

  function renderUsersChannel() {
    const { Wrapper } = makeWrapper();
    renderHook(
      () => useRealtimeChannel({ channel: "users", event: "changed", invalidateKey: ["users"] }),
      { wrapper: Wrapper },
    );
    return {
      fireAuthEvent: (globalThis as Record<string, unknown>).__fireAuthEvent as (
        event: string,
      ) => void,
      emitStatus: (connection: number, status: string) =>
        (mockSubscribe.mock.calls[connection]?.[0] as (status: string) => void)(status),
    };
  }

  it.each(["SIGNED_IN", "TOKEN_REFRESHED"])("keeps a healthy channel open on %s", (event) => {
    const { fireAuthEvent, emitStatus } = renderUsersChannel();
    emitStatus(0, "SUBSCRIBED");

    fireAuthEvent(event);

    expect(mockChannel).toHaveBeenCalledOnce();
    expect(mockRemoveChannel).not.toHaveBeenCalled();
    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });

  it("refetches once when the tab regains focus before the drop is reported", () => {
    const { fireAuthEvent, emitStatus } = renderUsersChannel();
    emitStatus(0, "SUBSCRIBED");

    fireAuthEvent("SIGNED_IN");
    emitStatus(0, "CHANNEL_ERROR");
    emitStatus(mockSubscribe.mock.calls.length - 1, "SUBSCRIBED");

    expect(mockInvalidateQueries).toHaveBeenCalledOnce();
  });

  it("reopens and refetches on the next sign-in after the server closes the channel", () => {
    const { fireAuthEvent, emitStatus } = renderUsersChannel();
    emitStatus(0, "SUBSCRIBED");

    emitStatus(0, "CLOSED");
    fireAuthEvent("SIGNED_IN");
    expect(mockChannel).toHaveBeenCalledTimes(2);
    emitStatus(1, "SUBSCRIBED");

    expect(mockInvalidateQueries).toHaveBeenCalledOnce();
  });

  it("refetches once when the connection drops and comes back, not on the first connection", () => {
    const { Wrapper } = makeWrapper();
    renderHook(
      () => useRealtimeChannel({ channel: "users", event: "changed", invalidateKey: ["users"] }),
      { wrapper: Wrapper },
    );
    const emitStatus = mockSubscribe.mock.calls[0]?.[0] as (status: string) => void;

    emitStatus("SUBSCRIBED");
    expect(mockInvalidateQueries).not.toHaveBeenCalled();

    emitStatus("CHANNEL_ERROR");
    emitStatus("CHANNEL_ERROR");
    emitStatus("SUBSCRIBED");
    expect(mockInvalidateQueries).toHaveBeenCalledExactlyOnceWith({ queryKey: ["users"] });
  });

  it("refetches on the first connection too when asked, for a change before it listened", () => {
    const { Wrapper } = makeWrapper();
    renderHook(
      () =>
        useRealtimeChannel({
          channel: "users",
          event: "changed",
          invalidateKey: ["users"],
          alsoOnConnect: true,
        }),
      { wrapper: Wrapper },
    );
    const emitStatus = mockSubscribe.mock.calls[0]?.[0] as (status: string) => void;

    emitStatus("SUBSCRIBED");
    expect(mockInvalidateQueries).toHaveBeenCalledExactlyOnceWith({ queryKey: ["users"] });
  });

  it("reads invalidateKey via ref so a new array reference each render does NOT re-mount the channel", () => {
    const { Wrapper } = makeWrapper();
    let key = ["settings"] as readonly unknown[];

    const { rerender } = renderHook(
      () =>
        useRealtimeChannel({
          channel: "app-settings",
          event: "settings_changed",
          invalidateKey: key,
        }),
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
      () =>
        useRealtimeChannel({
          channel: "app-settings",
          event: "settings_changed",
          invalidateKey: key,
        }),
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

  it("unsubscribes the auth listener and removes the channel on unmount", () => {
    const { Wrapper } = makeWrapper();

    const { unmount } = renderHook(
      () =>
        useRealtimeChannel({ channel: "users", event: "user_updated", invalidateKey: ["users"] }),
      { wrapper: Wrapper },
    );

    unmount();

    expect(mockUnsubscribeAuth).toHaveBeenCalled();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it("returns nothing to the auth client, which would deadlock waiting for a promise", () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useRealtimeChannel({ channel: "x", event: "y", invalidateKey: ["x"] }), {
      wrapper: Wrapper,
    });

    const onAuthEvent = mockOnAuthStateChange.mock.calls[0]?.[0] as (event: string) => unknown;

    expect(onAuthEvent("TOKEN_REFRESHED")).toBeUndefined();
  });
});
