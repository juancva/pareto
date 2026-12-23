// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { posthog } = vi.hoisted(() => ({
  posthog: {
    captureExceptionImmediate: vi.fn(),
  },
}));

vi.mock("@/lib/observability/environment", () => ({ isObservabilityEnabled: () => true }));
vi.mock("@/lib/observability/posthog-server", () => ({ getPostHogServer: () => posthog }));

import { reportError } from "@/lib/observability";

describe("a server send to PostHog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("is done only when the event was delivered", async () => {
    let finishDelivery!: () => void;
    posthog.captureExceptionImmediate.mockReturnValue(
      new Promise<void>((resolve) => (finishDelivery = resolve)),
    );
    const onSent = vi.fn();

    const sent = reportError(new Error("boom")).then(onSent);
    await vi.waitFor(() => expect(posthog.captureExceptionImmediate).toHaveBeenCalledOnce());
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
