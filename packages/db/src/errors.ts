import { isAuthError } from "@supabase/supabase-js";
import type { AuthError, PostgrestError } from "@supabase/supabase-js";

/** Portable error reporter. Defaults to console.error. */
type ErrorReporter = (error: unknown, context?: Record<string, unknown>) => void;

let _reporter: ErrorReporter = (error, context) => {
  console.error("[pareto/db] Unexpected error", error, context);
};

/**
 * Override the default console reporter with a platform-specific impl
 * (e.g. apps/mobile/src/lib/observability `reportError` at app startup).
 * Calling without arguments resets to the default.
 */
export function setErrorReporter(fn?: ErrorReporter): void {
  _reporter = fn ?? ((error, context) => {
    console.error("[pareto/db] Unexpected error", error, context);
  });
}

/**
 * Report an unexpected error from the DB layer. Routed through the active
 * reporter (console by default; can be swapped via `setErrorReporter`).
 *
 * Note: not the same symbol as the app-level `reportError` from
 * `lib/observability` in apps/web or apps/mobile. The app-level one is a
 * higher-level observability sink (PostHog/Sentry/etc.) that the platform
 * wires INTO this reporter at startup via `setErrorReporter`. This function
 * is the package-internal hook; the observability symbol is the app entry point.
 */
export function reportError(error: unknown, context?: Record<string, unknown>): void {
  // Observability is best-effort: a throwing reporter (Sentry not yet flushed,
  // PostHog buffer full, etc.) must NOT replace the real error message that
  // bubbles to the user via handleError/toAppError downstream.
  try {
    _reporter(error, context);
  } catch {
    // swallow; do not nest a reporter failure into the caller's error path
  }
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
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: "Invalid email or password.",
  email_not_confirmed: "Please confirm your email before logging in.",
  user_not_found: "Invalid email or password.",
  email_exists: "An account with this email already exists.",
  // SSoT for password policy lives in @pareto/validators (validate-password.ts / PASSWORD_RULES).
  // Keep this string aligned with validatePassword()'s return message.
  weak_password:
    "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
  over_request_rate_limit: "Too many attempts. Please wait a moment and try again.",
  same_password: "New password must be different from your current password.",
  otp_expired: "The link has expired. Please request a new one.",
  session_not_found: "Your session has expired. Please request a new reset link.",
  flow_state_not_found: "Your reset link has expired. Please request a new one.",
  flow_state_expired: "Your reset link has expired. Please request a new one.",
  // SECURITY: `user_already_exists` is enumeration-sensitive. Pareto ships with
  // email confirmations OFF, so Supabase returns success with identities=[] for
  // already-registered emails (anti-enumeration signal); sign-up screens use
  // this entry only on the explicit identities-empty path, not on AuthError.
  // Forks that enable email confirmations MUST audit sign-up flows before
  // surfacing this string from a catch-AuthError handler.
  user_already_exists: "An account with this email already exists.",
  over_email_send_rate_limit: "Too many emails sent. Please try again in a few minutes.",
};

/** User-friendly messages for admin operation errors (Server Action results). */
export const ADMIN_OPERATION_MESSAGES: Record<string, string> = {
  admin_forbidden: "You don't have permission to change this user's email.",
  admin_invalid_input: "Invalid email address.",
  admin_cannot_modify_admin: "Cannot change another admin's email.",
  admin_email_exists: "This email is already in use.",
  admin_invalid_email: "Please enter a valid email address.",
};

export const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/**
 * Allowlist of strings safe to surface to the UI. Anything outside this set is
 * treated as a raw SDK message (e.g., PostgrestError) and replaced with
 * FALLBACK_MESSAGE to prevent information disclosure (column names, stack
 * traces, query hints). Hooks that need a bespoke user-facing message must add
 * it to ERROR_MESSAGES / AUTH_ERROR_MESSAGES (the SSoT for sanitized copy).
 */
const USER_FACING_MESSAGES: ReadonlySet<string> = new Set([
  FALLBACK_MESSAGE,
  ...Object.values(ERROR_MESSAGES),
  ...Object.values(AUTH_ERROR_MESSAGES),
  ...Object.values(ADMIN_OPERATION_MESSAGES),
]);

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
 * Returns true when `err` has the shape of a ZodError without importing zod.
 * Zod errors carry `name === "ZodError"` and a non-empty `issues` array.
 * Shape-based detection keeps packages/db dependency-free of zod.
 */
function isZodError(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const candidate = err as { name?: unknown; issues?: unknown };
  return candidate.name === "ZodError" && Array.isArray(candidate.issues);
}

/**
 * Handles unknown errors from any data mutation (RPC + Auth). Use in form catch
 * blocks that wrap mutation hooks. Returns Error.message only when it matches
 * the USER_FACING_MESSAGES allowlist (mapped via toAppError/toAuthError); any
 * unmapped message (raw PostgrestError, network stack, validation noise) is
 * replaced with FALLBACK_MESSAGE and logged via reportError. This is
 * defense-in-depth against an info-disclosure regression from a future hook
 * that forgets to wrap its errors.
 *
 * Zod parse errors are intercepted before the allowlist check because Zod's
 * default messages echo the input value (e.g. `Expected string, received
 * "<script>"`). The full ZodError is preserved in observability so developers
 * can debug validation failures. (ADR-0093 amendment 2026-05-19)
 */
export function handleError(err: unknown): string {
  if (isAuthError(err)) {
    return toAuthError(err).message;
  }
  if (isZodError(err)) {
    // Log the full ZodError for observability; never surface raw Zod messages
    // to the UI — they may echo user input, including injected content.
    // Cast to Error if shape-only (e.g. test forgery `{name: "ZodError", issues: [...]}`)
    // so reportError preserves the issues array instead of `[object Object]`.
    const reportable = err instanceof Error ? err : Object.assign(new Error("ZodError"), err);
    reportError(reportable, { type: "ZodError" });
    return "Invalid input. Please check your entries.";
  }
  if (err instanceof Error && USER_FACING_MESSAGES.has(err.message)) {
    return err.message;
  }
  reportError(err instanceof Error ? err : new Error(String(err)));
  return FALLBACK_MESSAGE;
}
