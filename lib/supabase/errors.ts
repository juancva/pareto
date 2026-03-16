import type { PostgrestError } from "@supabase/supabase-js";
import { reportError } from "@/lib/observability";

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
