import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

type Deliver = (message: object) => void;

const { mockRefresh, deliver, realtime } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  deliver: new Map<string, Deliver>(),
  realtime: { status: null as ((status: string) => void) | null },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
vi.mock("@repo/db", () => ({
  createClient: () => {
    const channel = {
      on: (type: string, _filter: unknown, hear: Deliver) => {
        deliver.set(type, hear);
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

const publish = (event: string) => deliver.get("broadcast")?.({ event });
const confirm = () => deliver.get("system")?.({ extension: "system", status: "ok" });

import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";

describe("RealtimeRefreshListener", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockRefresh.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("gives the server action time to clear its cache before it refreshes", () => {
    render(<RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />);
    confirm();

    publish("settings_changed");
    vi.advanceTimersByTime(500);
    expect(mockRefresh).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("refreshes once when the connection drops and comes back, not on the first connection", async () => {
    render(<RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />);

    confirm();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(mockRefresh).not.toHaveBeenCalled();

    realtime.status?.("CHANNEL_ERROR");
    realtime.status?.("SUBSCRIBED");
    confirm();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(mockRefresh).toHaveBeenCalledOnce();
  });
});
