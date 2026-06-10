/**
 * Unit tests for _internal/log-storage-operation.ts
 * P2 — storage utility coverage. Sibling suites: timeout.test.ts, error-messages.test.ts.
 */

import { describe, it, expect, vi } from "vitest";

import { logStorageOperation, extractStatusCode } from "./log-storage-operation";
import type { ParetoClient } from "@repo/db/types";

function clientWithRpc(rpc: unknown): ParetoClient {
  return { rpc } as unknown as ParetoClient;
}

describe("logStorageOperation", () => {
  it("calls log_storage_integration with the mapped params", () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });

    logStorageOperation(clientWithRpc(rpc), "avatar_upload", {
      success: true,
      statusCode: 200,
      durationMs: 1234.6,
    });

    expect(rpc).toHaveBeenCalledWith("log_storage_integration", {
      p_operation: "avatar_upload",
      p_success: true,
      p_status_code: 200,
      p_duration_ms: 1235, // rounded
    });
  });

  it("omits status code when null/undefined", () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });

    logStorageOperation(clientWithRpc(rpc), "avatar_upload", {
      success: false,
      statusCode: null,
      durationMs: 10,
    });

    expect(rpc).toHaveBeenCalledWith(
      "log_storage_integration",
      expect.objectContaining({ p_status_code: undefined }),
    );
  });

  it("swallows a synchronous rpc throw (outhouse principle)", () => {
    const rpc = vi.fn(() => {
      throw new Error("client not ready");
    });

    expect(() =>
      logStorageOperation(clientWithRpc(rpc), "avatar_upload", { success: true, durationMs: 1 }),
    ).not.toThrow();
  });

  it("swallows an async rpc rejection", async () => {
    const rpc = vi.fn().mockRejectedValue(new Error("network"));

    logStorageOperation(clientWithRpc(rpc), "avatar_upload", { success: true, durationMs: 1 });
    // Flush microtasks; an unhandled rejection would fail the test run.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(rpc).toHaveBeenCalled();
  });
});

describe("extractStatusCode", () => {
  it("reads numeric status (RN adapter errors)", () => {
    expect(extractStatusCode(Object.assign(new Error("x"), { status: 413 }))).toBe(413);
  });

  it("reads numeric-string statusCode (supabase-js storage errors)", () => {
    expect(extractStatusCode({ statusCode: "503" })).toBe(503);
  });

  it("returns null for network/timeout errors without status", () => {
    expect(extractStatusCode(new Error("Upload timed out after 30000ms"))).toBeNull();
    expect(extractStatusCode(null)).toBeNull();
    expect(extractStatusCode(undefined)).toBeNull();
    expect(extractStatusCode({ statusCode: "not-a-number" })).toBeNull();
  });
});
