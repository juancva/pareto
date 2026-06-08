/**
 * Public error constants for @repo/storage.
 * Consumers import from "@repo/storage", not from internal paths.
 */

/**
 * Error prefixes produced by uploadFile for client-side validation failures
 * (thrown before any network call). Callers match with `.startsWith(prefix)`,
 * so each entry is treated as a prefix. Exact strings are valid prefixes of
 * themselves; entries with dynamic suffixes (size in MB) MUST be listed as
 * just the static prefix.
 *
 * Used by UI components (e.g. file-upload.tsx) to distinguish retryable
 * errors (network, server) from non-retryable ones (wrong MIME, empty, oversized).
 * Coupling is intentional: this constant makes the contract explicit and type-safe.
 *
 * Keep in sync with the throws in uploadFile (file.ts client-side validation block).
 */
export const VALIDATION_ERROR_PREFIXES: readonly string[] = [
  "This file type is not supported.",
  "File is empty.",
  "File must be smaller than", // dynamic suffix: " {N} MB."
  "The compressed image format is not allowed. Disable compressIfImage or include image/webp in `mime`.",
] as const;

/** Exact messages from uploadAvatar / toUploadUserMessage — safe to show in UI. */
export const UPLOAD_USER_FACING_MESSAGES: readonly string[] = [
  "Session expired. Please sign in again.",
  "File is not a valid image. Accepted formats: JPEG, PNG, WebP, GIF.",
  "Image compression produced an empty file.",
  "You don't have permission to perform this action.",
  "Storage is unavailable. Please try again later.",
  "The file is too large. Please use a smaller file.",
  "Network error. Check your connection and try again.",
  "The upload timed out. Please try again.",
  "Upload failed. Please try again.",
] as const;

/**
 * Maps uploadAvatar (and related) errors to UI copy. Unlike handleError from
 * @repo/db, this trusts upload-layer messages — they are already sanitized by
 * toUploadUserMessage or thrown explicitly in the adapter.
 */
export function getUploadErrorMessage(
  err: unknown,
  fallback = "Upload failed. Please try again.",
): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const msg = err.message;
  if ((UPLOAD_USER_FACING_MESSAGES as readonly string[]).includes(msg)) return msg;
  if (VALIDATION_ERROR_PREFIXES.some((prefix) => msg.startsWith(prefix))) return msg;
  if (msg.length > 0 && msg.length <= 200) return msg;
  return fallback;
}
