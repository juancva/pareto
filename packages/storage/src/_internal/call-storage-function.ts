import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { withUploadTimeout } from "./timeout";

type Envelope<T> = { data?: T; error?: { code: string; message: string } | null } | null;

export async function callStorageFunction<T>(
  name: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<T | undefined> {
  const { data, error } = await withUploadTimeout(
    () => createClient().functions.invoke<Envelope<T>>(name, { body }),
    timeoutMs,
  );
  const failure = error ?? data?.error;
  if (failure) throw toAppError(failure);
  return data?.data;
}
