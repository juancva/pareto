export interface WithRetryOptions {
  maxAttempts: number;
  delaysMs: readonly number[];
  shouldRetry: (err: unknown) => boolean;
}

export async function withRetry<T>(fn: () => Promise<T>, opts: WithRetryOptions): Promise<T> {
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

export function defaultShouldRetryUpload(err: unknown): boolean {
  if (err == null) return false;
  const status = extractStatus(err);
  if (status === null) return true;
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
