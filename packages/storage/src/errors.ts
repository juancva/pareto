/**
 * Public error constants for @pareto/storage.
 * Consumers import from "@pareto/storage", not from internal paths.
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
