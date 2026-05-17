/**
 * Maps raw Supabase / storage errors to user-friendly copy.
 * L3 lesson from avatar upload: never surface raw SDK errors to the user.
 * Shared by all storage adapters.
 */

/** Patterns to detect Supabase error codes and messages. */
const PATTERNS: Array<{ test: (err: unknown) => boolean; message: string }> = [
  {
    // Row-Level Security violation
    test: (err) =>
      hasErrorCode(err, "42501") || containsMessage(err, "RLS") || containsMessage(err, "row-level security"),
    message: "You don't have permission to perform this action.",
  },
  {
    // Storage bucket not found
    test: (err) => containsMessage(err, "Bucket not found") || containsMessage(err, "bucket not found"),
    message: "Storage is unavailable. Please try again later.",
  },
  {
    // Payload too large
    test: (err) =>
      containsMessage(err, "Payload too large") ||
      containsMessage(err, "payload too large") ||
      containsMessage(err, "Entity Too Large") ||
      isStatusCode(err, 413),
    message: "The file is too large. Please use a smaller file.",
  },
  {
    // Network / fetch errors
    test: (err) =>
      err instanceof TypeError ||
      containsMessage(err, "Failed to fetch") ||
      containsMessage(err, "NetworkError") ||
      containsMessage(err, "network error"),
    message: "Network error. Check your connection and try again.",
  },
  {
    // Timeout
    test: (err) => containsMessage(err, "timed out") || containsMessage(err, "Upload timed out"),
    message: "The upload timed out. Please try again.",
  },
];

function hasErrorCode(err: unknown, code: string): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === code;
}

function containsMessage(err: unknown, substr: string): boolean {
  if (typeof err === "string") return err.includes(substr);
  if (err instanceof Error) return err.message.includes(substr);
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message).includes(substr);
  }
  return false;
}

function isStatusCode(err: unknown, code: number): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    (err as { status: unknown }).status === code
  );
}

/**
 * Exact error strings produced by uploadFile for validation failures (client-side,
 * before any network call). Used by UI components to distinguish retryable errors
 * (network, server) from non-retryable ones (wrong MIME type, file too large).
 * Coupling is intentional: the constant makes the coupling explicit and type-safe.
 */
export const VALIDATION_ERROR_MESSAGES: readonly string[] = [
  "This file type is not supported.",
  // Size error uses a dynamic maxMB suffix; match via startsWith in callers
  // or add the specific size string. For broad matching we export the prefix.
  "File must be smaller than",
  "The compressed image format is not allowed. Disable compressIfImage or include image/webp in `mime`.",
] as const;

/**
 * Maps a raw error from Supabase storage or the upload flow to a
 * user-friendly string. Always returns a non-empty string.
 */
export function toUploadUserMessage(error: unknown): string {
  for (const { test, message } of PATTERNS) {
    if (test(error)) return message;
  }
  return "Upload failed. Please try again.";
}
