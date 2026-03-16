import type { PostgrestError } from "@supabase/supabase-js";
import { reportError } from "@/lib/observability";

/** User-friendly messages for common Supabase/PostgREST error codes. */
const ERROR_MESSAGES: Record<string, string> = {
  "23505": "This record already exists.",
  "23503": "A related record was not found.",
  "42501": "You don't have permission to perform this action.",
  "42883": "This operation is not available. Please try again later.",
  PGRST116: "The requested record was not found.",
  PGRST301: "Connection to the database timed out. Please try again.",
};

export const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/** Maps a PostgREST error to a user-friendly Error, logging the raw error via observability. */
export function toAppError(error: PostgrestError): Error {
  reportError(error, { code: error.code, details: error.details });
  const message = ERROR_MESSAGES[error.code] ?? FALLBACK_MESSAGE;
  return new Error(message);
}
