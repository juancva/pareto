import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { z } from "zod/v4";
import { withUploadTimeout } from "./timeout";

const refusalSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

async function answeredFailure(error: unknown): Promise<unknown> {
  if (!(error instanceof Error && "context" in error)) return error;
  if (!(error.context instanceof Response)) return error;
  const refusal = refusalSchema.safeParse(await error.context.json().catch(() => null));
  return refusal.success ? refusal.data.error : error;
}

export async function callStorageFunction(
  name: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<unknown> {
  const { data, error } = await withUploadTimeout(
    () => createClient().functions.invoke<unknown>(name, { body }),
    timeoutMs,
  );
  if (error) throw toAppError(await answeredFailure(error));
  return data;
}
