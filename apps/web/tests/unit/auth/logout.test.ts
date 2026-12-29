import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockSignOut, mockReportError } = vi.hoisted(() => ({
  mockSignOut: vi.fn(),
  mockReportError: vi.fn(),
}));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));
vi.mock("@repo/db", () => ({ createClient: () => ({ auth: { signOut: mockSignOut } }) }));

import { performLogout } from "@/lib/auth/logout";

describe("performLogout", () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockSignOut.mockResolvedValue({ error: null });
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

  it("resolves without throwing when fetch throws synchronously", async () => {
    fetchMock.mockImplementation(() => {
      throw new Error("Synchronous client error");
    });

    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("signs out the browser client after the server, so every open tab hears it", async () => {
    await performLogout();

    expect(mockSignOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
    expect(fetchMock).toHaveBeenCalledBefore(mockSignOut);
  });

  it("still signs out this browser when the server cannot be reached", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await performLogout();
    expect(mockSignOut).toHaveBeenCalledOnce();
  });

  it.each([
    ["throws", (failure: Error) => mockSignOut.mockRejectedValue(failure)],
    ["answers", (failure: Error) => mockSignOut.mockResolvedValue({ error: failure })],
  ])(
    "fails and reports when the browser client %s that the session is open",
    async (_how, fail) => {
      const failure = new Error("sign out refused");
      fail(failure);
      await expect(performLogout()).rejects.toMatchObject({ code: "unexpected", cause: failure });
      expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
        failure,
        expect.objectContaining({ source: "logout" }),
      );
    },
  );

  it("reports a server that answers but does not close the session", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await performLogout();
    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
      new Error("The logout route answered 500"),
      { source: "logout" },
    );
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
    mockSignOut.mockRejectedValueOnce(new Error("storage blocked"));
    await expect(performLogout()).rejects.toThrow();
    await performLogout();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
