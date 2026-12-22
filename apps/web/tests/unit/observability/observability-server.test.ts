// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { posthog } = vi.hoisted(() => ({
  posthog: {
    captureExceptionImmediate: vi.fn(),
    captureImmediate: vi.fn(),
    identifyImmediate: vi.fn(),
  },
}));

vi.mock("@/lib/observability/environment", () => ({ isObservabilityEnabled: () => true }));
vi.mock("@/lib/observability/posthog-server", () => ({ getPostHogServer: () => posthog }));

import { identifyUser, reportError, trackEvent } from "@/lib/observability";

describe("a server send to PostHog", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["reportError", posthog.captureExceptionImmediate, () => reportError(new Error("boom"))],
    [
      "trackEvent",
      posthog.captureImmediate,
      () => trackEvent("order.created", { distinctId: "u" }),
    ],
    ["identifyUser", posthog.identifyImmediate, () => identifyUser("u")],
  ])("%s is done only when the event was delivered", async (_name, deliver, send) => {
    let finishDelivery!: () => void;
    deliver.mockReturnValue(new Promise<void>((resolve) => (finishDelivery = resolve)));
    const onSent = vi.fn();

    const sent = Promise.resolve(send()).then(onSent);
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
    expect(onSent).not.toHaveBeenCalled();

    finishDelivery();
    await sent;
    expect(onSent).toHaveBeenCalledOnce();
  });

  it("never rejects when PostHog is down", async () => {
    posthog.captureExceptionImmediate.mockRejectedValue(new Error("offline"));
    await expect(reportError(new Error("boom"))).resolves.toBeUndefined();
  });
});
