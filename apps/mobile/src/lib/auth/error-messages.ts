/**
 * Map raw Supabase auth errors to user-friendly messages.
 *
 * Supabase returns implementation details in `error.message` (e.g.,
 * "Invalid login credentials", "User already registered"). Showing these
 * verbatim leaks internals and confuses non-technical users.
 *
 * This map covers the common cases. Unmapped errors fall back to a generic
 * message; the original is still reported via `reportError()` for debugging.
 */
const MESSAGE_MAP: Record<string, string> = {
  "Invalid login credentials": "The email or password is incorrect.",
  "Email not confirmed": "Please confirm your email before signing in.",
  "User already registered": "An account with this email already exists.",
  "Password should be at least 6 characters.": "Password must be at least 8 characters.",
  "New password should be different from the old password.":
    "Choose a password different from your current one.",
  "For security purposes, you can only request this after 60 seconds.":
    "Please wait a moment before trying again.",
  "Email rate limit exceeded": "Too many attempts. Please try again in a few minutes.",
};

export function friendlyAuthError(rawMessage: string | undefined | null): string {
  if (!rawMessage) return "Something went wrong. Please try again.";
  return MESSAGE_MAP[rawMessage] ?? "Something went wrong. Please try again.";
}
