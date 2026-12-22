/**
 * Unit tests for the in-memory rate limiter at `apps/web/lib/security/rate-limit.ts`
 * AND its Deno twin at `supabase/functions/_shared/rate-limit.ts` (ADR-0080
 * two-adapters policy: same caller-facing semantics, runtime-specific files).
 *
 * Regression guard for two critical Phase 5B-3 fixes:
 *   CRIT-1: insertion-order eviction allowed flood-bypass; mitigated by
 *           delete-then-set on every checkRateLimit (LRU-on-write).
 *   CRIT-2: unbounded map between cleanups; mitigated by MAX_STORE_SIZE cap.
 *
 * Both copies run the same LRU + cap suite. Drift between them is the failure
 * mode ADR-0080 was written to prevent: a fix to one and not the other ships
 * silently. The Deno file uses only Web Standard APIs (Request, Map,
 * Date.now), so vitest can import and exercise it under jsdom unchanged.
 *
 * The rate limiter is a security primitive consumed by /api/auth/post-signup-email (Node)
 * and the storage and webhook Edge Functions (Deno). Regressions here are
 * silent and exploitable, so we test the contract on both adapters.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module holds singleton state via a private Map. We re-import after
// resetModules() in beforeEach so each test gets a fresh store.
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
    // Different key has its own bucket.
    expect(checkRateLimit("b", config).allowed).toBe(true);
  });

  // --- CRIT-1 regression: LRU-on-write eviction order ---

  it("re-anchors an active key on each call so flood-evicts attacker keys first", async () => {
    const { checkRateLimit } = await freshLimiter();
    // maxRequests intentionally high so the active key never hits its own
    // rate-limit cap during the test (this isolates eviction behavior from
    // RL-denial behavior).
    const config = { maxRequests: 1_000, windowSeconds: 3_600 };

    // T=0: legit user starts a counter.
    checkRateLimit("active-legit", config);

    // Attacker floods up to MAX_STORE_SIZE so the next push triggers eviction.
    // We interleave: every flood key, the legit user also makes a call. Under
    // LRU-on-write, the legit re-anchor pushes it to the tail of insertion
    // order while the single-use flood entries pile up at the head.
    for (let i = 0; i < 9_999; i++) {
      checkRateLimit(`flood-${i}`, config);
      // Legit re-anchors every 100 flood entries to keep it at the tail.
      if (i % 100 === 0) {
        checkRateLimit("active-legit", config);
      }
    }

    // Cross the cap by flushing more entries; eviction proceeds from head
    // (oldest insertion). Because legit was re-anchored, it sits at the tail
    // and survives.
    for (let i = 9_999; i < 10_500; i++) {
      checkRateLimit(`flood-${i}`, config);
    }

    // Verify legit counter survived (count > 1, allowed still). If it had
    // been evicted, a fresh call would reset count to 1 (remaining = 999).
    const result = checkRateLimit("active-legit", config);
    expect(result.allowed).toBe(true);
    // Loop re-anchored ~101 times (1 initial + 100 at i=0,100,...,9900 + this
    // call), so a survived entry has remaining ~898. A bound near that pins
    // both ends: catches eviction (would jump to 999) and partial regression
    // (would land somewhere in the middle).
    expect(result.remaining).toBeLessThan(950);
    expect(result.remaining).toBeGreaterThan(800);
  });

  it("evicts oldest entries when MAX_STORE_SIZE exceeded", async () => {
    const { checkRateLimit } = await freshLimiter();
    const config = { maxRequests: 5, windowSeconds: 3600 }; // long window, not expiring

    // First 100 keys; "first" is the oldest.
    for (let i = 0; i < 100; i++) {
      checkRateLimit(`k-${i}`, config);
    }

    // Push to exactly MAX_STORE_SIZE. The 100 originals stay at the head.
    for (let i = 100; i < 10_000; i++) {
      checkRateLimit(`k-${i}`, config);
    }

    // Cross the cap; cleanup should evict the oldest (k-0, k-1, ...) since
    // none have expired and the cap is 10_000.
    checkRateLimit("k-overflow", config);

    // k-0 was the oldest non-touched key; expect it was evicted, so a re-call
    // looks like a brand-new entry.
    const result = checkRateLimit("k-0", config);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4); // fresh entry: count = 1, max = 5
  });
});

// ── Deno twin (ADR-0080 two-adapters parity) ──────────────────────────────────
//
// Same suite, different module. Imports the Deno file directly via relative
// path. The Deno file uses Web Standard APIs only, so it runs unchanged under
// vitest's jsdom environment. If a fix lands on one adapter and not the
// other, the matching test below regresses.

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
});

describe("rateLimitKeyFromRequest (Deno helper)", () => {
  it("prefers cf-connecting-ip over x-real-ip and x-forwarded-for", async () => {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    const req = new Request("https://example.test/", {
      headers: {
        "cf-connecting-ip": "9.9.9.9",
        "x-real-ip": "5.5.5.5",
        "x-forwarded-for": "1.1.1.1, 2.2.2.2",
      },
    });
    expect(rateLimitKeyFromRequest(req, "send-email")).toBe("9.9.9.9:send-email");
  });

  it("falls back to x-real-ip when cf-connecting-ip is absent", async () => {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    const req = new Request("https://example.test/", {
      headers: {
        "x-real-ip": "5.5.5.5",
        "x-forwarded-for": "1.1.1.1, 2.2.2.2",
      },
    });
    expect(rateLimitKeyFromRequest(req, "send-email")).toBe("5.5.5.5:send-email");
  });

  it("uses the rightmost segment of x-forwarded-for (proxy-appended, not client-prefixed)", async () => {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    // Attacker prefixes the header with a fake first segment; the proxy
    // appends the real client IP at the end. The trusted segment is the last.
    const req = new Request("https://example.test/", {
      headers: { "x-forwarded-for": " attacker-spoof, 5.6.7.8 , 1.2.3.4 " },
    });
    expect(rateLimitKeyFromRequest(req)).toBe("1.2.3.4");
  });

  it("composes ip:endpoint when an endpoint is given", async () => {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    const req = new Request("https://example.test/", {
      headers: { "x-real-ip": "1.2.3.4" },
    });
    expect(rateLimitKeyFromRequest(req, "send-email")).toBe("1.2.3.4:send-email");
  });

  it("returns null when no trusted IP header is present (caller fails closed)", async () => {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    const req = new Request("https://example.test/");
    expect(rateLimitKeyFromRequest(req, "send-email")).toBeNull();
  });

  it("returns null when x-forwarded-for is whitespace only", async () => {
    const { rateLimitKeyFromRequest } = await freshDenoLimiter();
    const req = new Request("https://example.test/", {
      headers: { "x-forwarded-for": " , , " },
    });
    expect(rateLimitKeyFromRequest(req)).toBeNull();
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
    // Math.ceil(1_700_000_000_500 / 1000) = 1_700_000_001
    expect(headers["X-RateLimit-Reset"]).toBe("1700000001");
  });
});
