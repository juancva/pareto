// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { captureExceptionImmediate, env } = vi.hoisted(() => ({
  captureExceptionImmediate: vi.fn(),
  env: { NEXT_PUBLIC_SITE_URL: "", NEXT_PUBLIC_OBSERVABILITY_ENABLED: false },
}));

vi.mock("@/lib/env", () => ({ env }));
vi.mock("posthog-node", () => ({
  PostHog: class {
    captureExceptionImmediate = captureExceptionImmediate;
  },
}));

import { reportError } from "@/lib/observability";

describe("a server send to PostHog", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    env.NEXT_PUBLIC_SITE_URL = "https://app.example.com";
    env.NEXT_PUBLIC_OBSERVABILITY_ENABLED = false;
  });
  afterEach(() => vi.unstubAllEnvs());

  it("says which environment failed, and names nobody", async () => {
    await reportError(new Error("boom"), { source: "job" });
    expect(captureExceptionImmediate).toHaveBeenCalledExactlyOnceWith(
      new Error("boom"),
      "anonymous",
      { source: "job", environment: "preview" },
    );
  });

  it("is not done by a production build on this machine, until it is asked for", async () => {
    env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    vi.stubEnv("VERCEL_ENV", "");
    await reportError(new Error("boom"));
    expect(captureExceptionImmediate).not.toHaveBeenCalled();

    env.NEXT_PUBLIC_OBSERVABILITY_ENABLED = true;
    await reportError(new Error("boom"));
    expect(captureExceptionImmediate).toHaveBeenCalledOnce();
  });

  it("is done only when the event was delivered", async () => {
    let finishDelivery!: () => void;
    captureExceptionImmediate.mockReturnValue(
      new Promise<void>((resolve) => (finishDelivery = resolve)),
    );
    const onSent = vi.fn();

    const sent = reportError(new Error("boom")).then(onSent);
    await vi.waitFor(() => expect(captureExceptionImmediate).toHaveBeenCalledOnce());
    expect(onSent).not.toHaveBeenCalled();

    finishDelivery();
    await sent;
    expect(onSent).toHaveBeenCalledOnce();
  });

  it("never rejects when PostHog is down", async () => {
    captureExceptionImmediate.mockRejectedValue(new Error("offline"));
    await expect(reportError(new Error("boom"))).resolves.toBeUndefined();
  });
});
