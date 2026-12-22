import { isAuthError } from "@supabase/supabase-js";
import type { AuthError, PostgrestError } from "@supabase/supabase-js";

function logUnexpected(error: unknown, context?: Record<string, unknown>): void {
  console.error("[pareto/db] Unexpected error", error, context);
}

const ERROR_MESSAGES: Record<string, string> = {
  "23505": "This record already exists.",
  "23503": "A related record was not found.",
  "42501": "You don't have permission to perform this action.",
  "42883": "This operation is not available. Please try again later.",
  "22023": "Invalid input. Please check your data and try again.",
  "28000": "Your session has expired. Please log in again.",
  "40001": "This record was changed by someone else. Reload and try again.",
  P0002: "The requested record was not found.",
  PGRST116: "The requested record was not found.",
  PGRST301: "Connection to the database timed out. Please try again.",
};

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: "Invalid email or password.",
  email_not_confirmed: "Please confirm your email before logging in.",
  user_not_found: "Invalid email or password.",
  email_exists: "An account with this email already exists.",
  weak_password:
    "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
  over_request_rate_limit: "Too many attempts. Please wait a moment and try again.",
  same_password: "New password must be different from your current password.",
  otp_expired: "The link has expired. Please request a new one.",
  session_not_found: "Your session has expired. Please request a new reset link.",
  flow_state_not_found: "Your reset link has expired. Please request a new one.",
  flow_state_expired: "Your reset link has expired. Please request a new one.",
  // WHY: show this message only on the empty-identities sign-up path; elsewhere it reveals which emails are registered.
  user_already_exists: "An account with this email already exists.",
  over_email_send_rate_limit:
    "We just sent you an email. Please wait about a minute before requesting another.",
};

export const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

const USER_FACING_MESSAGES: ReadonlySet<string> = new Set([
  FALLBACK_MESSAGE,
  ...Object.values(ERROR_MESSAGES),
  ...Object.values(AUTH_ERROR_MESSAGES),
]);

export function toAppError(error: PostgrestError): Error {
  const message = ERROR_MESSAGES[error.code] ?? FALLBACK_MESSAGE;
  const isExpected = error.code in ERROR_MESSAGES;
  if (!isExpected) {
    logUnexpected(error, { code: error.code, details: error.details });
  }
  return new Error(message, { cause: error });
}

export function toAuthError(error: AuthError): Error {
  const code = error.code ?? "";
  const message = AUTH_ERROR_MESSAGES[code] ?? FALLBACK_MESSAGE;
  const isExpected = code in AUTH_ERROR_MESSAGES;
  if (!isExpected) {
    logUnexpected(error, { code, status: error.status });
  }
  return new Error(message, { cause: error });
}

export function handleAuthError(err: unknown): string {
  if (isAuthError(err)) {
    return toAuthError(err).message;
  }
  logUnexpected(err instanceof Error ? err : new Error(String(err)));
  return FALLBACK_MESSAGE;
}

function isZodError(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const candidate = err as { name?: unknown; issues?: unknown };
  return candidate.name === "ZodError" && Array.isArray(candidate.issues);
}

export function handleError(err: unknown): string {
  if (isAuthError(err)) {
    return toAuthError(err).message;
  }
  if (isZodError(err)) {
    const reportable = err instanceof Error ? err : Object.assign(new Error("ZodError"), err);
    logUnexpected(reportable, { type: "ZodError" });
    return "Invalid input. Please check your entries.";
  }
  if (err instanceof Error && USER_FACING_MESSAGES.has(err.message)) {
    return err.message;
  }
  logUnexpected(err instanceof Error ? err : new Error(String(err)));
  return FALLBACK_MESSAGE;
}
