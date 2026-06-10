/**
 * Unit tests for performLogout().
 * P0 — logout is part of the auth flow; silently failing would leave sessions active.
 *
 * As of `4eb1dc4`, `performLogout` is a thin client-side wrapper that POSTs to
 * `/api/auth/logout`. The actual signOut + server-side logging happens in the
 * route handler (apps/web/app/api/auth/logout/route.ts). These tests verify
 * the client wrapper only:
 *   - POSTs to /api/auth/logout with credentials+keepalive
 *   - Swallows fetch failures so callers always proceed to redirect
 *
 * Route handler logging behavior is covered by integration tests; here we
 * scope to the pure client surface.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { performLogout } from "@/lib/auth/logout";

describe("performLogout", () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({ ok: true });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it("POSTs to /api/auth/logout with credentials and keepalive", async () => {
    await performLogout();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        keepalive: true,
      }),
    );
  });

  it("resolves without throwing when fetch succeeds", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("resolves without throwing when fetch rejects (best-effort logout)", async () => {
    fetchMock.mockRejectedValue(new Error("Network error during logout"));

    // Must NOT throw — callers depend on this for unconditional redirect
    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("resolves without throwing when fetch throws synchronously", async () => {
    fetchMock.mockImplementation(() => {
      throw new Error("Synchronous client error");
    });

    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("dedupes concurrent calls into one POST (Strict Mode double-effect)", async () => {
    // Regression: React Strict Mode double-invokes the /logout page effect in
    // dev (mount -> cleanup -> remount); the cleanup cannot abort the fetch, so
    // a single user logout wrote TWO audit rows ~5ms apart. Concurrent calls
    // must share one in-flight request.
    let resolveFetch!: (value: { ok: boolean }) => void;
    fetchMock.mockImplementation(
      () => new Promise<{ ok: boolean }>((resolve) => (resolveFetch = resolve)),
    );

    const first = performLogout();
    const second = performLogout();
    resolveFetch({ ok: true });
    await Promise.all([first, second]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allows a fresh POST after the previous logout settles", async () => {
    // The dedupe window is in-flight only: a user who logs out, logs back in,
    // and logs out again must produce a second real request (and audit row).
    await performLogout();
    await performLogout();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
