import { AppError, errorDetail, toAppError, type AppErrorCode } from "@repo/db/errors";
import { actionFail, ALERTED_BY_THE_SERVER, type ActionError } from "@/lib/actions/types";
import { logError } from "@/lib/logging";

export type CodeOverrides = Partial<Record<string, AppErrorCode>>;

const SERVER_LOST_ITS_CONNECTION: CodeOverrides = { network: "unavailable" };

export function failAction(
  source: string,
  error: unknown,
  overrides: CodeOverrides = {},
): ActionError {
  const { message, providerCode } = errorDetail(error);
  const { code } = toAppError(error);
  const shown = overrides[providerCode ?? ""] ?? SERVER_LOST_ITS_CONNECTION[code] ?? code;
  const { reference } = new AppError(shown);

  void logError(
    source,
    message,
    { code: shown, providerCode, reference },
    { alert: ALERTED_BY_THE_SERVER.has(shown) },
  );
  return actionFail(shown, reference);
}
