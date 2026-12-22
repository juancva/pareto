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

    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("resolves without throwing when fetch throws synchronously", async () => {
    fetchMock.mockImplementation(() => {
      throw new Error("Synchronous client error");
    });

    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("dedupes concurrent calls into one POST (Strict Mode double-effect)", async () => {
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
    await performLogout();
    await performLogout();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
