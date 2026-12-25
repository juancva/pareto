import { beforeEach, describe, it, expect, vi } from "vitest";

import {
  logStorageOperation,
  extractStatusCode,
  type StorageOperationOutcome,
} from "./log-storage-operation";
import type { ParetoClient } from "@repo/db/types";

function clientWithRpc(rpc: unknown): ParetoClient {
  return { rpc } as unknown as ParetoClient;
}

describe("logStorageOperation", () => {
  const reportLogFailure = vi.fn();
  const log = (rpc: unknown, outcome: Partial<StorageOperationOutcome> = {}) =>
    logStorageOperation(
      clientWithRpc(rpc),
      "avatar_upload",
      { success: true, durationMs: 1, ...outcome },
      reportLogFailure,
    );

  beforeEach(() => vi.clearAllMocks());

  it("calls log_storage_integration with the mapped params", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });

    await log(rpc, { statusCode: 200, durationMs: 1234.6 });

    expect(rpc).toHaveBeenCalledWith("log_storage_integration", {
      p_operation: "avatar_upload",
      p_success: true,
      p_status_code: 200,
      p_duration_ms: 1235,
    });
    expect(reportLogFailure).not.toHaveBeenCalled();
  });

  it("omits status code when null/undefined", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });

    await log(rpc, { success: false, statusCode: null });

    expect(rpc).toHaveBeenCalledWith(
      "log_storage_integration",
      expect.objectContaining({ p_status_code: undefined }),
    );
  });

  const refused = { message: "permission denied", code: "42501" };
  const offline = new Error("network");
  const notReady = new Error("client not ready");
  it.each<[string, () => unknown, unknown]>([
    ["the database refuses it", () => Promise.resolve({ error: refused }), refused],
    ["the network fails", () => Promise.reject(offline), offline],
    [
      "the client throws",
      () => {
        throw notReady;
      },
      notReady,
    ],
  ])(
    "reports a log that was not written because %s, without failing",
    async (_case, rpc, cause) => {
      await expect(log(rpc)).resolves.toBeUndefined();
      expect(reportLogFailure).toHaveBeenCalledExactlyOnceWith(cause);
    },
  );
});

describe("extractStatusCode", () => {
  it("reads numeric status (RN adapter errors)", () => {
    expect(extractStatusCode(Object.assign(new Error("x"), { status: 413 }))).toBe(413);
  });

  it("reads numeric-string statusCode (supabase-js storage errors)", () => {
    expect(extractStatusCode({ statusCode: "503" })).toBe(503);
  });

  it("prefers the code of the answer over the HTTP status, which storage reports as 400", () => {
    expect(extractStatusCode({ status: 400, statusCode: "503" })).toBe(503);
  });

  it("returns null for network/timeout errors without status", () => {
    expect(extractStatusCode(new Error("Upload timed out after 30000ms"))).toBeNull();
    expect(extractStatusCode(null)).toBeNull();
    expect(extractStatusCode(undefined)).toBeNull();
    expect(extractStatusCode({ statusCode: "not-a-number" })).toBeNull();
  });
});
