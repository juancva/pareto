import { errorDetail, toAppError, type AppError, type AppErrorCode } from "@repo/db/errors";
import { reportError } from "@/lib/observability";

const FIXED_BY_THE_PERSON: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "invalid_credentials",
  "wrong_current_password",
  "email_not_confirmed",
  "email_exists",
  "sign_up_refused",
  "terms_changed",
  "invalid_email",
  "weak_password",
  "same_password",
  "legal_page_empty",
  "file_type_unsupported",
  "file_empty",
  "file_over_limit",
  "file_too_large",
  "image_invalid",
]);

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
  const { providerCode } = errorDetail(failure);
  reportError(cause ?? failure, {
    ...context,
    source,
    code,
    reference,
    ...(providerCode && providerCode !== code && { providerCode }),
  });
  return failure;
}
