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

export function recordSent(store: Map<string, number>, key: string, now: number): void {
  store.set(key, now);
}

export function pruneExpired(store: Map<string, number>, now: number, ttlMs: number): void {
  for (const [key, seenAt] of store) {
    if (now - seenAt > ttlMs) store.delete(key);
  }
}
