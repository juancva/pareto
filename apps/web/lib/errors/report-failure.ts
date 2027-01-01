import { AppError, errorDetail, isErrorCode, toAppError, type AppErrorCode } from "@repo/db/errors";
import { ALERTED_BY_THE_SERVER } from "@/lib/actions/types";
import { reportError } from "@/lib/observability";

const FIXED_BY_THE_PERSON: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "invalid_credentials",
  "wrong_current_password",
  "email_not_confirmed",
  "email_exists",
  "sign_up_closed",
  "deactivated",
  "terms_changed",
  "wrong_code",
  "code_used_up",
  "too_many_codes",
  "link_expired",
  "invalid_email",
  "weak_password",
  "same_password",
  "cannot_modify_admin",
  "cannot_modify_self",
  "cannot_change_own_role",
  "cannot_deactivate_self",
  "too_many_to_export",
  "legal_page_empty",
  "organization_needs_owner",
  "invitation_closed",
  "invitation_for_another",
  "already_member",
  "too_many_invitations",
  "too_many_to_address",
  "has_account",
  "already_invited",
  "too_many_app_invitations_to_address",
  "invitation_not_pending",
  "confirm_email_first",
  "file_type_unsupported",
  "file_empty",
  "file_over_limit",
  "file_too_large",
  "image_invalid",
  "conflict",
  "unsaved_changes",
]);

function digestOfServer(error: unknown): string | undefined {
  const { digest }: { digest?: unknown } = Object(error);
  return typeof digest === "string" ? digest : undefined;
}

function serverAlreadyAlerted(failure: AppError & { failedOnServer?: boolean }): boolean {
  const cameFromServer = failure.failedOnServer || digestOfServer(failure.cause) !== undefined;
  return cameFromServer && ALERTED_BY_THE_SERVER.has(failure.code);
}

export function failureOf(error: unknown): AppError {
  const digest = digestOfServer(error);
  if (!digest) return toAppError(error);
  return isErrorCode(digest)
    ? new AppError(digest, { cause: error })
    : new AppError("unexpected", { cause: error, reference: digest });
}

export function reportFailure(
  source: string,
  error: unknown,
  context?: Record<string, unknown>,
): AppError {
  const failure = failureOf(error);
  return FIXED_BY_THE_PERSON.has(failure.code)
    ? failure
    : reportHiddenFailure(source, failure, context);
}

export function reportHiddenFailure(
  source: string,
  error: unknown,
  context?: Record<string, unknown>,
): AppError {
  const failure = failureOf(error);
  if (serverAlreadyAlerted(failure)) return failure;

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
