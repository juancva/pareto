/**
 * Idempotency helpers for the send-email-hook.
 *
 * Extracted as pure functions so the dedup invariant is testable without
 * standing up the full handler. The store is passed explicitly so tests can
 * use a fresh Map per test case.
 *
 * Invariant: dedup is recorded ONLY after a successful send, so a failed
 * send does NOT suppress GoTrue's retry. recordSent is called in the
 * success path; shouldSuppress is checked BEFORE the send attempt.
 */

/** Check whether a key has been seen within the TTL window. */
export function shouldSuppress(
  store: Map<string, number>,
  key: string,
  now: number,
  ttlMs: number,
): boolean {
  const seenAt = store.get(key);
  if (seenAt === undefined) return false;
  return now - seenAt <= ttlMs;
}

/** Record a successful send. Must be called AFTER a confirmed success. */
export function recordSent(
  store: Map<string, number>,
  key: string,
  now: number,
): void {
  store.set(key, now);
}

/**
 * Drop entries older than TTL. Call when the store exceeds a size threshold
 * to avoid O(n) overhead on every request.
 */
export function pruneExpired(
  store: Map<string, number>,
  now: number,
  ttlMs: number,
): void {
  for (const [key, seenAt] of store) {
    if (now - seenAt > ttlMs) store.delete(key);
  }
}
