import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@repo/db/errors";

vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));

import { logError } from "@/lib/logging";
import { onRequestError } from "@/instrumentation";

const request = {
  path: "/portal/account?token=secret",
  method: "GET",
  headers: { cookie: "session" },
};
const context = {
  routerKind: "App Router",
  routePath: "/portal/account",
  routeType: "render",
  revalidateReason: undefined,
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
});
afterEach(() => vi.unstubAllEnvs());

describe("an error that no code on the server handled", () => {
  it("is logged and alerted under the reference that the error screen shows, without the request", async () => {
    const crash = Object.assign(new TypeError("raw detail"), { digest: "3141592653" });
    await onRequestError(crash, request, context);
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      "next/render",
      "raw detail",
      { reference: "3141592653", route: "/portal/account", method: "GET" },
      {
        alert: true,
        fingerprint: expect.stringContaining("next/render /portal/account TypeError"),
      },
    );
  });

  it("opens one issue for each place that crashes, whatever text the visitor sends", async () => {
    const parseBody = (junk: string) =>
      new Error(`Unexpected token ${junk}\n    at ${junk} (x.js:1:1)`);
    const renderPage = () => new Error("cannot read properties of undefined");
    for (const crash of [parseBody("aaa"), parseBody("bbb"), renderPage()]) {
      await onRequestError(crash, request, context);
    }
    const [junk, otherJunk, crash] = vi
      .mocked(logError)
      .mock.calls.map(([, , , options]) => options?.fingerprint);
    expect(otherJunk).toBe(junk);
    expect(crash).not.toBe(junk);
    expect(crash).toMatch(/renderPage .*instrumentation\.test\.ts\)$/);
  });

  it.each([
    ["by its code", new AppError("unavailable"), "unavailable"],
    ["by its reference", new AppError("unexpected", { reference: "0A1B2C3D" }), "0A1B2C3D"],
  ])("is not logged twice when whoever threw it did, %s", async (_how, failure, digest) => {
    await onRequestError(Object.assign(failure, { digest }), request, context);
    expect(logError).not.toHaveBeenCalled();
  });
});
