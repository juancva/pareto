import { errorDetail, toAppError, type AppError, type AppErrorCode } from "@repo/db/errors";
import { logBrowserFailure } from "@/lib/errors/log-browser-failure";
import { reportError } from "@/lib/observability";

const FIXED_BY_THE_PERSON: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "invalid_credentials",
  "wrong_current_password",
  "email_not_confirmed",
  "email_exists",
  "sign_up_refused",
  "invalid_email",
  "weak_password",
  "same_password",
  "file_type_unsupported",
  "file_empty",
  "file_over_limit",
  "file_too_large",
  "image_invalid",
]);

const MAX_DETAIL_LENGTH = 500;

export function reportFailure(
  source: string,
  error: unknown,
  context?: Record<string, unknown>,
): AppError {
  const failure = toAppError(error);
  return FIXED_BY_THE_PERSON.has(failure.code)
    ? failure
    : reportHiddenFailure(source, failure, context);
}

export function reportHiddenFailure(
  source: string,
  error: unknown,
  context?: Record<string, unknown>,
): AppError {
  const failure = toAppError(error);
  const { code, reference, cause } = failure;
  reportError(cause ?? failure, { ...context, source, code, reference });

  const alreadyLoggedByTheServer = cause === undefined;
  if (alreadyLoggedByTheServer || code === "network") return failure;

  const { message, providerCode } = errorDetail(failure);
  logBrowserFailure({
    source,
    code,
    message: message.slice(0, MAX_DETAIL_LENGTH),
    providerCode,
    reference,
  }).catch(() => {});
  return failure;
}
