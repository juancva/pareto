import { errorDetail, toAppError, type AppErrorCode } from "@repo/db/errors";
import { ALERTED_BY_THE_SERVER } from "@/lib/actions/types";
import { logError } from "@/lib/logging";

export function codeOnTheServer(error: unknown): AppErrorCode {
  const { code } = toAppError(error);
  return code === "network" ? "unavailable" : code;
}

export function logFailure(
  source: string,
  error: unknown,
  context: Record<string, unknown> = {},
  code = codeOnTheServer(error),
): void {
  const { message, providerCode } = errorDetail(error);
  void logError(
    source,
    message,
    { ...context, code, providerCode },
    { alert: ALERTED_BY_THE_SERVER.has(code) },
  );
}
