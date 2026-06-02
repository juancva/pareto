/**
 * Dedup helpers — unit tests.
 *
 * Verifies the core idempotency invariant: a key is suppressed only within
 * the TTL window, AND only after recordSent is called (a failed send must
 * NOT suppress the retry).
 *
 * Run: deno test supabase/functions/send-email-hook/ --allow-env --allow-net --allow-read --node-modules-dir=auto
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { pruneExpired, recordSent, shouldSuppress } from "./dedup.ts";

const TTL = 5 * 60 * 1000; // 5 min, same as production constant

Deno.test("shouldSuppress: key never recorded → not suppressed", () => {
  const store = new Map<string, number>();
  assertEquals(shouldSuppress(store, "key1", Date.now(), TTL), false);
});

Deno.test("shouldSuppress: key recorded within TTL → suppressed", () => {
  const store = new Map<string, number>();
  const now = Date.now();
  recordSent(store, "key1", now);
  assertEquals(shouldSuppress(store, "key1", now + 1_000, TTL), true);
});

Deno.test("shouldSuppress: key recorded, TTL expired → not suppressed", () => {
  const store = new Map<string, number>();
  const seenAt = Date.now() - TTL - 1; // one ms past expiry
  recordSent(store, "key1", seenAt);
  assertEquals(shouldSuppress(store, "key1", Date.now(), TTL), false);
});

Deno.test("recordSent then shouldSuppress: independent keys do not interfere", () => {
  const store = new Map<string, number>();
  const now = Date.now();
  recordSent(store, "a:signup", now);
  assertEquals(shouldSuppress(store, "a:signup", now, TTL), true);
  assertEquals(shouldSuppress(store, "b:recovery", now, TTL), false);
});

Deno.test("pruneExpired: removes expired entries, keeps fresh ones", () => {
  const store = new Map<string, number>();
  const now = Date.now();
  recordSent(store, "old", now - TTL - 1);
  recordSent(store, "fresh", now);
  pruneExpired(store, now, TTL);
  assertEquals(store.has("old"), false);
  assertEquals(store.has("fresh"), true);
});
