// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function freshLimiter() {
  vi.resetModules();
  return await import("@/lib/security/rate-limit");
}

async function freshDenoLimiter() {
  vi.resetModules();
  return await import("../../../../../supabase/functions/_shared/rate-limit.ts");
}

describe("checkRateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-05T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to maxRequests within the window", async () => {
    const { checkRateLimit } = await freshLimiter();
    const config = { maxRequests: 3, windowSeconds: 60 };

    expect(checkRateLimit("user:1", config).allowed).toBe(true);
    expect(checkRateLimit("user:1", config).allowed).toBe(true);
    expect(checkRateLimit("user:1", config).allowed).toBe(true);
    const fourth = checkRateLimit("user:1", config);
    expect(fourth.allowed).toBe(false);
    expect(fourth.remaining).toBe(0);
  });

  it("resets the counter after the window expires", async () => {
    const { checkRateLimit } = await freshLimiter();
    const config = { maxRequests: 2, windowSeconds: 60 };

    checkRateLimit("user:2", config);
    checkRateLimit("user:2", config);
    expect(checkRateLimit("user:2", config).allowed).toBe(false);

    vi.advanceTimersByTime(61_000);

    expect(checkRateLimit("user:2", config).allowed).toBe(true);
  });

  it("returns sane defaults when config is non-positive", async () => {
    const { checkRateLimit } = await freshLimiter();
    expect(checkRateLimit("k", { maxRequests: 0, windowSeconds: 60 }).allowed).toBe(true);
    expect(checkRateLimit("k", { maxRequests: 5, windowSeconds: 0 }).allowed).toBe(true);
  });

  it("isolates buckets by key", async () => {
    const { checkRateLimit } = await freshLimiter();
    const config = { maxRequests: 1, windowSeconds: 60 };

    expect(checkRateLimit("a", config).allowed).toBe(true);
    expect(checkRateLimit("a", config).allowed).toBe(false);
    expect(checkRateLimit("b", config).allowed).toBe(true);
  });

  it("re-anchors an active key on each call so flood-evicts attacker keys first", async () => {
    const { checkRateLimit } = await freshLimiter();
    const config = { maxRequests: 1_000, windowSeconds: 3_600 };

    checkRateLimit("active-legit", config);

    for (let i = 0; i < 9_999; i++) {
      checkRateLimit(`flood-${i}`, config);
      if (i % 100 === 0) {
        checkRateLimit("active-legit", config);
      }
    }

    for (let i = 9_999; i < 10_500; i++) {
      checkRateLimit(`flood-${i}`, config);
    }

    const result = checkRateLimit("active-legit", config);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBeLessThan(950);
    expect(result.remaining).toBeGreaterThan(800);
  });

  it("evicts oldest entries when MAX_STORE_SIZE exceeded", async () => {
    const { checkRateLimit } = await freshLimiter();
    const config = { maxRequests: 5, windowSeconds: 3600 };

    for (let i = 0; i < 100; i++) {
      checkRateLimit(`k-${i}`, config);
    }

    for (let i = 100; i < 10_000; i++) {
      checkRateLimit(`k-${i}`, config);
    }

    checkRateLimit("k-overflow", config);

    const result = checkRateLimit("k-0", config);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4);
  });
});

describe("checkRateLimit (Deno _shared/rate-limit.ts)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-05T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to maxRequests within the window", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    const config = { maxRequests: 3, windowSeconds: 60 };

    expect(checkRateLimit("user:1", config).allowed).toBe(true);
    expect(checkRateLimit("user:1", config).allowed).toBe(true);
    expect(checkRateLimit("user:1", config).allowed).toBe(true);
    const fourth = checkRateLimit("user:1", config);
    expect(fourth.allowed).toBe(false);
    expect(fourth.remaining).toBe(0);
  });

  it("resets the counter after the window expires", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    const config = { maxRequests: 2, windowSeconds: 60 };

    checkRateLimit("user:2", config);
    checkRateLimit("user:2", config);
    expect(checkRateLimit("user:2", config).allowed).toBe(false);

    vi.advanceTimersByTime(61_000);

    expect(checkRateLimit("user:2", config).allowed).toBe(true);
  });

  it("returns sane defaults when config is non-positive", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    expect(checkRateLimit("k", { maxRequests: 0, windowSeconds: 60 }).allowed).toBe(true);
    expect(checkRateLimit("k", { maxRequests: 5, windowSeconds: 0 }).allowed).toBe(true);
  });

  it("isolates buckets by key", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    const config = { maxRequests: 1, windowSeconds: 60 };

    expect(checkRateLimit("a", config).allowed).toBe(true);
    expect(checkRateLimit("a", config).allowed).toBe(false);
    expect(checkRateLimit("b", config).allowed).toBe(true);
  });

  it("re-anchors an active key on each call so flood-evicts attacker keys first", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    const config = { maxRequests: 1_000, windowSeconds: 3_600 };

    checkRateLimit("active-legit", config);
    for (let i = 0; i < 9_999; i++) {
      checkRateLimit(`flood-${i}`, config);
      if (i % 100 === 0) {
        checkRateLimit("active-legit", config);
      }
    }
    for (let i = 9_999; i < 10_500; i++) {
      checkRateLimit(`flood-${i}`, config);
    }

    const result = checkRateLimit("active-legit", config);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBeLessThan(950);
    expect(result.remaining).toBeGreaterThan(800);
  });

  it("evicts oldest entries when MAX_STORE_SIZE exceeded", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    const config = { maxRequests: 5, windowSeconds: 3600 };

    for (let i = 0; i < 100; i++) {
      checkRateLimit(`k-${i}`, config);
    }
    for (let i = 100; i < 10_000; i++) {
      checkRateLimit(`k-${i}`, config);
    }
    checkRateLimit("k-overflow", config);

    const result = checkRateLimit("k-0", config);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4);
  });

  it("evicts flood keys, not a returning user whose window just expired and restarted", async () => {
    const { checkRateLimit } = await freshDenoLimiter();
    const userConfig = { maxRequests: 5, windowSeconds: 10 };
    const floodConfig = { maxRequests: 5, windowSeconds: 3_600 };

    checkRateLimit("returning-user", userConfig);
    for (let i = 0; i < 9_999; i++) checkRateLimit(`flood-${i}`, floodConfig);

    vi.advanceTimersByTime(11_000);
    checkRateLimit("returning-user", userConfig);
    checkRateLimit("flood-overflow", floodConfig);

    expect(checkRateLimit("returning-user", userConfig).remaining).toBe(3);
  });
});

describe("rateLimitKeyFromRequest (Deno helper)", () => {
  async function keyFor(headers: Record<string, string>, endpoint?: string) {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    return rateLimitKeyFromRequest(new Request("http://x", { headers }), endpoint);
  }

  it("counts by the address Cloudflare saw, whatever else the caller sends", async () => {
    const headers = {
      "cf-connecting-ip": "9.9.9.9",
      "x-real-ip": "5.5.5.5",
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    };
    expect(await keyFor(headers, "send-email")).toBe("9.9.9.9:send-email");
    expect(await keyFor(headers)).toBe("9.9.9.9");
  });

  it.each([
    ["x-real-ip", "5.5.5.5"],
    ["x-forwarded-for", "1.1.1.1, 2.2.2.2"],
    ["cf-connecting-ip", "  "],
  ])("gives no key when the only address is %s: %s", async (name, value) => {
    expect(await keyFor({ [name]: value }, "send-email")).toBeNull();
  });
});

describe("rateLimitHeaders (Deno helper)", () => {
  it("emits X-RateLimit-Remaining and X-RateLimit-Reset (epoch seconds)", async () => {
    const { rateLimitHeaders } = await freshDenoLimiter();
    const headers = rateLimitHeaders({
      allowed: true,
      remaining: 5,
      resetAt: 1_700_000_000_500,
    });
    expect(headers["X-RateLimit-Remaining"]).toBe("5");
    expect(headers["X-RateLimit-Reset"]).toBe("1700000001");
  });
});
