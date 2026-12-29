import { extractStatusCode } from "./extract-status-code";
import { withUploadTimeout } from "./timeout";

const RETRY_DELAYS_MS = [1000, 3000];
const PATH_TAKEN = 409;
const REQUEST_TIMEOUT = 408;
const TOO_MANY_REQUESTS = 429;

type UploadToNewPath = () => Promise<{ error: unknown }>;

export async function sendUpload(
  toNewPath: UploadToNewPath,
  timeoutMs: number,
  failedAttempts = 0,
): Promise<void> {
  const { error } = await withUploadTimeout(toNewPath, timeoutMs);
  if (!error) return;

  const status = extractStatusCode(error);
  const storedByAnEarlierAttempt = failedAttempts > 0 && status === PATH_TAKEN;
  if (storedByAnEarlierAttempt) return;

  const delayMs = RETRY_DELAYS_MS[failedAttempts];
  if (delayMs === undefined || !canPassNextTime(status)) throw error;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  await sendUpload(toNewPath, timeoutMs, failedAttempts + 1);
}

function canPassNextTime(status: number | null): boolean {
  return (
    status === null || status >= 500 || status === REQUEST_TIMEOUT || status === TOO_MANY_REQUESTS
  );
}
