/**
 * Generic retry-with-backoff helper for the storage adapters.
 *
 * Used by file.ts (uploadFile) and avatar.ts (uploadAvatar) to recover from
 * transient network or server errors during the signed-URL upload step.
 * Extracted at 2 callers (rather than waiting for the third) because the
 * two adapters have drifted before (ADR-0080) and inlining the retry loop
 * twice would re-introduce that failure mode.
 *
 * The Edge Function calls (create-upload-url, confirm-file) are NOT wrapped:
 * they are rate-limited and the Supabase Functions runtime handles its own
 * transport retries. Only the direct blob upload (which hits Supabase
 * Storage) needs application-level retry.
 */

export interface WithRetryOptions {
  /** Total attempts including the first try (so 3 = original + 2 retries). */
  maxAttempts: number;
  /** Delay (ms) before each retry. length must equal maxAttempts - 1. */
  delaysMs: readonly number[];
  /** Returns true if the error should trigger a retry. */
  shouldRetry: (err: unknown) => boolean;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: WithRetryOptions,
): Promise<T> {
  if (opts.maxAttempts < 1) {
    throw new Error("withRetry: maxAttempts must be >= 1");
  }
  if (opts.delaysMs.length < opts.maxAttempts - 1) {
    throw new Error(
      `withRetry: delaysMs length (${opts.delaysMs.length}) must be >= maxAttempts - 1 (${opts.maxAttempts - 1})`,
    );
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < opts.maxAttempts; attempt++) {
    if (attempt > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, opts.delaysMs[attempt - 1]));
    }
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === opts.maxAttempts - 1) break;
      if (!opts.shouldRetry(err)) break;
    }
  }
  throw lastError;
}

/**
 * Default retry policy for storage uploads.
 *
 * Retry on: network errors (no `status` field), HTTP 5xx, HTTP 408 (timeout),
 * HTTP 429 (rate limit). NOT on 4xx (validation, auth) since those would
 * fail identically on retry and retrying 401/403 would mask real auth bugs.
 *
 * Errors thrown as plain Error (message-based) are treated as network-class
 * and retried. Errors with a `.status` numeric field are classified by code.
 */
export function defaultShouldRetryUpload(err: unknown): boolean {
  if (err == null) return false;
  const status = extractStatus(err);
  if (status === null) return true; // network/transport error
  if (status >= 500 && status < 600) return true;
  if (status === 408 || status === 429) return true;
  return false;
}

function extractStatus(err: unknown): number | null {
  if (typeof err !== "object" || err === null) return null;
  const maybeStatus = (err as { status?: unknown }).status;
  if (typeof maybeStatus === "number") return maybeStatus;
  return null;
}
