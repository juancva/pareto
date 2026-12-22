import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { mockRefresh, realtime } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  realtime: { broadcast: null as (() => void) | null },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
vi.mock("@repo/db", () => ({
  createClient: () => {
    const channel = {
      on: (_type: string, _filter: unknown, onBroadcast: () => void) => {
        realtime.broadcast = onBroadcast;
        return channel;
      },
      subscribe: () => channel,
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
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("gives the server action time to clear its cache before it refreshes", () => {
    render(<RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />);

    realtime.broadcast?.();
    vi.advanceTimersByTime(500);
    expect(mockRefresh).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });
});
