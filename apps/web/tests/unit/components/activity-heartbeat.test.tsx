import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { reportError } from "@/lib/observability";

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(() => {
  vi.useFakeTimers();
  rpc.mockReset().mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("records the person on arrival, every minute and when the tab returns, and not while it is hidden", () => {
  const { unmount } = render(<ActivityHeartbeat />);
  expect(rpc.mock.calls).toEqual([["touch_user_activity"]]);
  vi.advanceTimersByTime(60_000);
  expect(rpc).toHaveBeenCalledTimes(2);

  setVisibility("hidden");
  vi.advanceTimersByTime(180_000);
  expect(rpc).toHaveBeenCalledTimes(2);

  setVisibility("visible");
  expect(rpc).toHaveBeenCalledTimes(3);
  unmount();
  vi.advanceTimersByTime(60_000);
  expect(rpc).toHaveBeenCalledTimes(3);
});

it("reports a failure, and stays silent over the limit of calls, which it would report every minute", async () => {
  rpc.mockResolvedValueOnce({
    error: { code: "rate_limit_exceeded", message: "Too many requests" },
  });
  rpc.mockResolvedValueOnce({ error: { code: "XX000", message: "broken" } });
  render(<ActivityHeartbeat />);
  await vi.advanceTimersByTimeAsync(0);
  expect(reportError).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reportError).toHaveBeenCalledOnce();
});
