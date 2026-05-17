import { isAuthError } from "@supabase/supabase-js";
import type { AuthError, PostgrestError } from "@supabase/supabase-js";

/** Portable fallback: logs unexpected errors to console. Apps can override by wrapping these functions. */
function reportError(error: unknown, context?: Record<string, unknown>): void {
  console.error("[pareto/db] Unexpected error", error, context);
}

/** User-friendly messages for common Supabase/PostgREST error codes. */
const ERROR_MESSAGES: Record<string, string> = {
  "23505": "This record already exists.",
  "23503": "A related record was not found.",
  "42501": "You don't have permission to perform this action.",
  "42883": "This operation is not available. Please try again later.",
  "22023": "Invalid input. Please check your data and try again.",
  "28000": "Your session has expired. Please log in again.",
  P0002: "The requested record was not found.",
  PGRST116: "The requested record was not found.",
  PGRST301: "Connection to the database timed out. Please try again.",
};

/** User-friendly messages for common Supabase Auth error codes. */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: "Invalid email or password.",
  email_not_confirmed: "Please confirm your email before logging in.",
  user_not_found: "Invalid email or password.",
  email_exists: "An account with this email already exists.",
  weak_password: "Password is too weak. Use at least 6 characters.",
  over_request_rate_limit: "Too many attempts. Please wait a moment and try again.",
  same_password: "New password must be different from your current password.",
  otp_expired: "The link has expired. Please request a new one.",
  session_not_found: "Your session has expired. Please request a new reset link.",
  flow_state_not_found: "Your reset link has expired. Please request a new one.",
  flow_state_expired: "Your reset link has expired. Please request a new one.",
};

export const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/** Maps a PostgREST error to a user-friendly Error, logging unexpected errors via observability. */
export function toAppError(error: PostgrestError): Error {
  const message = ERROR_MESSAGES[error.code] ?? FALLBACK_MESSAGE;
  const isExpected = error.code in ERROR_MESSAGES;
  if (!isExpected) {
    reportError(error, { code: error.code, details: error.details });
  }
  return new Error(message);
}

/** Maps a Supabase AuthError to a user-friendly Error, logging unexpected errors via observability. */
export function toAuthError(error: AuthError): Error {
  const code = error.code ?? "";
  const message = AUTH_ERROR_MESSAGES[code] ?? FALLBACK_MESSAGE;
  const isExpected = code in AUTH_ERROR_MESSAGES;
  if (!isExpected) {
    reportError(error, { code, status: error.status });
  }
  return new Error(message);
}

/** Handles unknown errors from auth operations. Use in catch blocks to avoid unsafe casts. */
export function handleAuthError(err: unknown): string {
  if (isAuthError(err)) {
    return toAuthError(err).message;
  }
  reportError(err instanceof Error ? err : new Error(String(err)));
  return FALLBACK_MESSAGE;
}

/**
 * Handles unknown errors from any data mutation (RPC + Auth). Use in form catch blocks
 * that wrap mutation hooks. Trusts that hooks throw via toAppError / toAuthError, so
 * Error.message is already user-facing. Falls back to FALLBACK_MESSAGE otherwise.
 */
export function handleError(err: unknown): string {
  if (isAuthError(err)) {
    return toAuthError(err).message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  reportError(err instanceof Error ? err : new Error(String(err)));
  return FALLBACK_MESSAGE;
}
