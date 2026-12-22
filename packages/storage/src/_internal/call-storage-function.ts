import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { withUploadTimeout } from "./timeout";

type Envelope<T> = { data?: T; error?: { code: string; message: string } | null } | null;

async function answeredFailure(error: unknown): Promise<unknown> {
  const response = (error as { context?: unknown }).context;
  if (!(response instanceof Response)) return error;
  const envelope = (await response.json().catch(() => null)) as Envelope<never>;
  return envelope?.error ?? error;
}

export async function callStorageFunction<T>(
  name: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<T | undefined> {
  const { data, error } = await withUploadTimeout(
    () => createClient().functions.invoke<Envelope<T>>(name, { body }),
    timeoutMs,
  );
  if (error) throw toAppError(await answeredFailure(error));
  return data?.data;
}
