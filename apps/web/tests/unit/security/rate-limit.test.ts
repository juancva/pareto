/**
 * Unit tests for the in-memory rate limiter at `apps/web/lib/security/rate-limit.ts`.
 *
 * Regression guard for two critical Phase 5B-3 fixes:
 *   CRIT-1: insertion-order eviction allowed flood-bypass; mitigated by
 *           delete-then-set on every checkRateLimit (LRU-on-write).
 *   CRIT-1: unbounded map between cleanups; mitigated by MAX_STORE_SIZE cap.
 *
 * The rate limiter is a security primitive consumed by /api/ai/chat and
 * indirectly by every Route Handler that calls checkRateLimit. Regressions
 * here are silent and exploitable, so we test the contract directly.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module holds singleton state via a private Map. We re-import after
// resetModules() in beforeEach so each test gets a fresh store.
async function freshLimiter() {
  vi.resetModules();
  return await import("@/lib/security/rate-limit");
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
    // been evicted, a fresh call would reset count to 1 (remaining = 99).
    const result = checkRateLimit("active-legit", config);
    expect(result.allowed).toBe(true);
    // If the entry had been evicted, count would reset to 1 → remaining = 999.
    // Survival means count > 1, so remaining < 999.
    expect(result.remaining).toBeLessThan(999);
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
