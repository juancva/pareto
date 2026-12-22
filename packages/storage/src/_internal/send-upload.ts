import { UPLOAD_MAX_RETRIES, UPLOAD_RETRY_DELAYS_MS } from "./constants";
import { extractStatusCode } from "./log-storage-operation";
import { withUploadTimeout } from "./timeout";
import { defaultShouldRetryUpload, withRetry } from "./with-retry";

const STORED_BY_AN_EARLIER_ATTEMPT = 409;

export async function sendUpload(
  toNewPath: () => Promise<{ error: unknown }>,
  timeoutMs: number,
): Promise<void> {
  await withRetry(
    async () => {
      const { error } = await withUploadTimeout(toNewPath, timeoutMs);
      if (error && extractStatusCode(error) !== STORED_BY_AN_EARLIER_ATTEMPT) throw error;
    },
    {
      maxAttempts: UPLOAD_MAX_RETRIES + 1,
      delaysMs: UPLOAD_RETRY_DELAYS_MS,
      shouldRetry: defaultShouldRetryUpload,
    },
  );
}
