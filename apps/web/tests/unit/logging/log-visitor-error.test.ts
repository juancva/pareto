// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError }));

import { logVisitorError } from "@/lib/logging/log-visitor-error";

const from = (address: string) => new Headers({ "x-forwarded-for": address });

describe("logVisitorError", () => {
  beforeEach(() => vi.clearAllMocks());

  it("writes a limited number of rows per address, and keeps the others", async () => {
    for (let call = 0; call < 30; call += 1) {
      await logVisitorError(from("203.0.113.1"), "auth/callback", "Missing OAuth code", {});
    }
    expect(logError).toHaveBeenCalledTimes(20);

    await logVisitorError(from("203.0.113.2"), "auth/callback", "Missing OAuth code", { a: 1 });
    expect(logError).toHaveBeenLastCalledWith("auth/callback", "Missing OAuth code", { a: 1 });
    expect(logError).toHaveBeenCalledTimes(21);
  });

  it("limits the rows that raise an alert too", async () => {
    for (let call = 0; call < 30; call += 1) {
      await logVisitorError(from("203.0.113.3"), "auth/confirm", "down", {}, { alert: true });
    }
    expect(logError).toHaveBeenCalledTimes(20);
    expect(logError).toHaveBeenLastCalledWith("auth/confirm", "down", {}, { alert: true });
  });
});
