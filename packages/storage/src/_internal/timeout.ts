/**
 * Upload timeout safety net. Without a total timeout, an upload can hang
 * indefinitely if the signed URL expires or the network stalls.
 */

/**
 * Races a factory callback (which receives an AbortSignal) against a timeout.
 * Using a callback instead of a pre-built Promise lets callers thread the signal
 * into their fetch/SDK call so the request is cancelled — not just ignored —
 * when the timeout fires. Rejects with an error message that
 * toUploadUserMessage will correctly classify as a timeout.
 *
 * Note: supabase-js does not expose AbortSignal on uploadToSignedUrl yet;
 * in those callers the signal is unused and the timeout race is the only
 * cancellation mechanism.
 */
export async function withUploadTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  ms: number,
): Promise<T> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Upload timed out after ${ms}ms`));
    }, ms);
  });

  try {
    return await Promise.race([fn(controller.signal), timeout]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}
