import type { ZodType } from "zod/v4";

import { toAppError } from "./errors";

const MAX_NAMED_FIELDS = 5;

export function parseReply<T>(schema: ZodType<T>, data: unknown, source: string): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const wrongFields = result.error.issues
    .slice(0, MAX_NAMED_FIELDS)
    .map(({ path, code }) => `${path.map(String).join(".") || "(root)"} ${code}`);
  throw toAppError(new Error(`Unexpected reply from ${source}: ${wrongFields.join(", ")}`));
}
