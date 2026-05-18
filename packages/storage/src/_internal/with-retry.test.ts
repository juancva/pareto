import { describe, it, expect, vi } from "vitest";
import { withRetry, defaultShouldRetryUpload } from "./with-retry";

const NO_DELAYS = [0, 0, 0] as const;

describe("withRetry", () => {
  it("returns the result on first success without retrying", async () => {
    const fn = vi.fn(async () => "ok");
    const result = await withRetry(fn, {
      maxAttempts: 3,
      delaysMs: NO_DELAYS,
      shouldRetry: () => true,
    });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on transient error and returns success", async () => {
    let calls = 0;
    const fn = vi.fn(async () => {
      calls += 1;
      if (calls < 2) throw new Error("network down");
      return "ok";
    });
    const result = await withRetry(fn, {
      maxAttempts: 3,
      delaysMs: NO_DELAYS,
      shouldRetry: () => true,
    });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("gives up after maxAttempts and rethrows the last error", async () => {
    const fn = vi.fn(async () => {
      throw new Error("always fails");
    });
    await expect(
      withRetry(fn, {
        maxAttempts: 3,
        delaysMs: NO_DELAYS,
        shouldRetry: () => true,
      }),
    ).rejects.toThrow("always fails");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("does not retry when shouldRetry returns false", async () => {
    const fn = vi.fn(async () => {
      const err = new Error("bad request");
      (err as Error & { status?: number }).status = 400;
      throw err;
    });
    await expect(
      withRetry(fn, {
        maxAttempts: 3,
        delaysMs: NO_DELAYS,
        shouldRetry: (err) => {
          const status = (err as { status?: number }).status;
          return status !== 400;
        },
      }),
    ).rejects.toThrow("bad request");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("throws if delaysMs is shorter than maxAttempts - 1", async () => {
    await expect(
      withRetry(async () => "x", {
        maxAttempts: 3,
        delaysMs: [100],
        shouldRetry: () => true,
      }),
    ).rejects.toThrow(/delaysMs length/);
  });

  it("throws if maxAttempts is < 1", async () => {
    await expect(
      withRetry(async () => "x", {
        maxAttempts: 0,
        delaysMs: [],
        shouldRetry: () => true,
      }),
    ).rejects.toThrow(/maxAttempts/);
  });
});

describe("defaultShouldRetryUpload", () => {
  it("retries on network errors (no status field)", () => {
    expect(defaultShouldRetryUpload(new Error("dns failed"))).toBe(true);
  });

  it("retries on HTTP 5xx", () => {
    const err = Object.assign(new Error("server error"), { status: 503 });
    expect(defaultShouldRetryUpload(err)).toBe(true);
  });

  it("retries on 408 and 429", () => {
    expect(defaultShouldRetryUpload(Object.assign(new Error(), { status: 408 }))).toBe(true);
    expect(defaultShouldRetryUpload(Object.assign(new Error(), { status: 429 }))).toBe(true);
  });

  it("does not retry on 4xx auth or validation errors", () => {
    expect(defaultShouldRetryUpload(Object.assign(new Error(), { status: 400 }))).toBe(false);
    expect(defaultShouldRetryUpload(Object.assign(new Error(), { status: 401 }))).toBe(false);
    expect(defaultShouldRetryUpload(Object.assign(new Error(), { status: 403 }))).toBe(false);
    expect(defaultShouldRetryUpload(Object.assign(new Error(), { status: 404 }))).toBe(false);
  });

  it("does not retry on null or undefined errors", () => {
    expect(defaultShouldRetryUpload(null)).toBe(false);
    expect(defaultShouldRetryUpload(undefined)).toBe(false);
  });
});
