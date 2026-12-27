declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

type WriteError = { message: string; code?: string };

const MAX_WAIT_MS = 2000;

export function writeInBackground(
  write: (signal: AbortSignal) => PromiseLike<{ error: WriteError | null }>,
  reportFailure: (error: WriteError) => void,
): void {
  EdgeRuntime.waitUntil(settle(write, reportFailure));
}

async function settle(
  write: Parameters<typeof writeInBackground>[0],
  reportFailure: Parameters<typeof writeInBackground>[1],
): Promise<void> {
  try {
    const { error } = await write(AbortSignal.timeout(MAX_WAIT_MS));
    if (error) reportFailure(error);
  } catch (err) {
    reportFailure({ message: err instanceof Error ? err.message : String(err) });
  }
}
