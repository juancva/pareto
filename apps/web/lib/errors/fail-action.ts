import { AppError, errorDetail, type AppErrorCode } from "@repo/db/errors";
import { actionFail, type ActionError } from "@/lib/actions/types";
import { codeOnTheServer, logFailure } from "@/lib/errors/log-failure";

export type CodeOverrides = Partial<Record<string, AppErrorCode>>;

export function failAction(
  source: string,
  error: unknown,
  overrides: CodeOverrides = {},
): ActionError {
  const code = overrides[errorDetail(error).providerCode ?? ""] ?? codeOnTheServer(error);
  const { reference } = new AppError(code);
  logFailure(source, error, { reference }, code);
  return actionFail(code, reference);
}
