import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogError, request } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  request: { ip: "203.0.113.1" },
}));
vi.unmock("@/lib/errors/log-browser-failure");
vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers({ "x-forwarded-for": request.ip })),
}));

import { logBrowserFailure } from "@/lib/errors/log-browser-failure";

const FAILURE = { source: "profile-form", code: "unexpected", message: "boom" };

beforeEach(() => vi.clearAllMocks());

describe("logBrowserFailure", () => {
  it("writes the detail and the reference to the log", async () => {
    await logBrowserFailure({ ...FAILURE, reference: "AB12CD34" });

    expect(mockLogError).toHaveBeenCalledWith("browser/profile-form", "boom", {
      code: "unexpected",
      reference: "AB12CD34",
    });
  });

  it.each([
    ["a detail over the limit", { ...FAILURE, message: "x".repeat(501) }],
    ["a reference that is not one", { ...FAILURE, reference: "<script>" }],
    ["a missing source", { code: "unexpected", message: "boom" }],
    ["nothing", null],
  ])("ignores %s", async (_what, raw) => {
    await logBrowserFailure(raw as never);
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("stops one address from filling the log, and still hears the others", async () => {
    request.ip = "203.0.113.2";
    for (let i = 0; i < 30; i++) await logBrowserFailure(FAILURE);
    expect(mockLogError).toHaveBeenCalledTimes(20);

    request.ip = "203.0.113.3";
    await logBrowserFailure(FAILURE);
    expect(mockLogError).toHaveBeenCalledTimes(21);
  });
});
