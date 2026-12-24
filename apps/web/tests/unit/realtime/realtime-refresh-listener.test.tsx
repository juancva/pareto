import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { mockRefresh, realtime } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  realtime: {
    broadcast: null as ((message: { event: string }) => void) | null,
    status: null as ((status: string) => void) | null,
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
vi.mock("@repo/db", () => ({
  createClient: () => {
    const channel = {
      on: (_type: string, _filter: unknown, onBroadcast: typeof realtime.broadcast) => {
        realtime.broadcast = onBroadcast;
        return channel;
      },
      subscribe: (onStatus: typeof realtime.status) => {
        realtime.status = onStatus;
        return channel;
      },
    };
    return {
      channel: () => channel,
      removeChannel: vi.fn(),
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
      },
    };
  },
}));

import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";

describe("RealtimeRefreshListener", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockRefresh.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("gives the server action time to clear its cache before it refreshes", () => {
    render(<RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />);

    realtime.broadcast?.({ event: "settings_changed" });
    vi.advanceTimersByTime(500);
    expect(mockRefresh).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("refreshes once when the connection drops and comes back, not on the first connection", () => {
    render(<RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />);

    realtime.status?.("SUBSCRIBED");
    vi.runAllTimers();
    expect(mockRefresh).not.toHaveBeenCalled();

    realtime.status?.("CHANNEL_ERROR");
    realtime.status?.("SUBSCRIBED");
    vi.runAllTimers();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("refreshes on the first connection when it is asked to", () => {
    render(
      <RealtimeRefreshListener
        channel="app-settings-updates"
        event="settings_changed"
        alsoOnConnect
      />,
    );
    realtime.status?.("SUBSCRIBED");
    vi.runAllTimers();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });
});
