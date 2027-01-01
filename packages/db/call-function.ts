import { z } from "zod/v4";
import { createClient } from "./client";
import { toAppError } from "./errors";

const refusalSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

async function answeredFailure(error: unknown): Promise<unknown> {
  if (!(error instanceof Error && "context" in error)) return error;
  if (!(error.context instanceof Response)) return error;
  const refusal = refusalSchema.safeParse(await error.context.json().catch(() => null));
  if (!refusal.success) return error;
  const retryAfter = Number(error.context.headers.get("Retry-After"));
  return { ...refusal.data.error, retryAfter };
}

export async function succeed<Reply>(
  request: PromiseLike<{ data: Reply; error: unknown }>,
): Promise<Reply> {
  const { data, error } = await request;
  if (error) throw toAppError(error);
  return data;
}

export async function callFunction(
  name: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<unknown> {
  const { data, error } = await createClient().functions.invoke<unknown>(name, { body, signal });
  if (error) throw toAppError(await answeredFailure(error));
  return data;
}
