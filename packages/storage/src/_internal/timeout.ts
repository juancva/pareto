/**
 * Upload timeout safety net.
 * L4 lesson from avatar upload: without a total timeout, an upload can hang
 * indefinitely if the signed URL expires or the network stalls. 30s is generous
 * enough for a 50MB file on a slow connection (~14 Mbps) while still protecting
 * against hung uploads.
 * See commit 41a2ff1.
 */

/**
 * Races a promise against a timeout. Rejects with an error message that
 * toUploadUserMessage will correctly classify as a timeout.
 */
export function withUploadTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;

  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`Upload timed out after ${ms}ms`));
    }, ms);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}
