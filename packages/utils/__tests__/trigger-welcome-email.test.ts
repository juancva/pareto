// P1: cross-platform welcome-email trigger helper (web + mobile both import it).
// Contract: never throws; non-ok / network failure -> { ok: false }.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { triggerWelcomeEmail } from "../src/index";

describe("triggerWelcomeEmail", () => {
  const baseUrl = "https://app.example.com";
  const token = "test-access-token";

  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("POSTs to /api/auth/post-signup-email with the bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, provider_id: "abc" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await triggerWelcomeEmail(token, baseUrl);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${baseUrl}/api/auth/post-signup-email`);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe(`Bearer ${token}`);
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("returns the parsed body on a 200 (sent)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, provider_id: "prov_1" }), { status: 200 }),
      ),
    );

    const result = await triggerWelcomeEmail(token, baseUrl);
    expect(result).toEqual({ ok: true, provider_id: "prov_1" });
  });

  it("passes through skipped:true (idempotent no-send)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, skipped: true }), { status: 200 }),
      ),
    );

    const result = await triggerWelcomeEmail(token, baseUrl);
    expect(result).toEqual({ ok: true, skipped: true });
  });

  it("returns { ok: false } on a non-ok response (does not throw)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("error", { status: 500 })),
    );

    const result = await triggerWelcomeEmail(token, baseUrl);
    expect(result).toEqual({ ok: false });
  });

  it("returns { ok: false } on a network error (does not throw)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const result = await triggerWelcomeEmail(token, baseUrl);
    expect(result).toEqual({ ok: false });
  });
});
