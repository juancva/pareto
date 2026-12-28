import { extractStatusCode } from "./extract-status-code";
import { withUploadTimeout } from "./timeout";

const RETRY_DELAYS_MS = [1000, 3000];
const STORED_BY_AN_EARLIER_ATTEMPT = 409;
const REQUEST_TIMEOUT = 408;
const TOO_MANY_REQUESTS = 429;

type UploadToNewPath = () => Promise<{ error: unknown }>;

export async function sendUpload(
  toNewPath: UploadToNewPath,
  timeoutMs: number,
  retryDelaysMs = RETRY_DELAYS_MS,
): Promise<void> {
  try {
    await sendOnce(toNewPath, timeoutMs);
  } catch (error) {
    const [delayMs, ...laterDelaysMs] = retryDelaysMs;
    if (delayMs === undefined || !canPassNextTime(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await sendUpload(toNewPath, timeoutMs, laterDelaysMs);
  }
}

async function sendOnce(toNewPath: UploadToNewPath, timeoutMs: number): Promise<void> {
  const { error } = await withUploadTimeout(toNewPath, timeoutMs);
  if (error && extractStatusCode(error) !== STORED_BY_AN_EARLIER_ATTEMPT) throw error;
}

function canPassNextTime(error: unknown): boolean {
  const status = extractStatusCode(error);
  return (
    status === null || status >= 500 || status === REQUEST_TIMEOUT || status === TOO_MANY_REQUESTS
  );
}
