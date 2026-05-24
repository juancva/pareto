/**
 * Unit tests for withUploadTimeout.
 * P2 — storage utility coverage.
 */

import { describe, it, expect, vi } from "vitest";
import { withUploadTimeout } from "./timeout";

describe("withUploadTimeout", () => {
  it("resolves with the original value when promise settles before timeout", async () => {
    const result = await withUploadTimeout(() => Promise.resolve("ok"), 5000);
    expect(result).toBe("ok");
  });

  it("rejects with a timeout error when promise exceeds the limit", async () => {
    vi.useFakeTimers();

    const neverResolves = new Promise<string>(() => {});
    const race = withUploadTimeout(() => neverResolves, 1000);

    vi.advanceTimersByTime(1001);

    await expect(race).rejects.toThrow("Upload timed out");

    vi.useRealTimers();
  });

  it("propagates rejection from the original promise", async () => {
    const failing = Promise.reject(new Error("network error"));
    await expect(withUploadTimeout(() => failing, 5000)).rejects.toThrow("network error");
  });
});
