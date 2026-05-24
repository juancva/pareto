/**
 * Web storage constants.
 *
 * Previously this file was a re-export shim pointing to
 * @pareto/storage/internal/constants (a package-internal file exposed via a
 * public export entry). That pattern leaked package internals over a public
 * subpath. Now the constants live here directly; packages/storage internal
 * modules continue to use their own copy in src/_internal/constants.ts.
 *
 * Two-adapters parity (ADR-0080): the TypeScript values below MUST stay in
 * sync with supabase/functions/_shared/storage-constants.ts (Deno half).
 * When adding or removing any value, edit both files in the same commit.
 */

export const AVATARS_BUCKET = "avatars";
export const FILES_BUCKET = "files";
export const TEMP_BUCKET = "temp";
export const SIGNED_URL_EXPIRY_SECONDS = 3600; // 1 hour

/** Buckets that accept file uploads via the upload URL flow. */
export const ALLOWED_UPLOAD_BUCKETS = new Set([FILES_BUCKET, TEMP_BUCKET]);

/** Valid entity types for file organization. Prevents path traversal. */
export const ALLOWED_ENTITY_TYPES = new Set([
  "general",
  "documents",
  "invoices",
  "receipts",
  "avatars",
  "attachments",
]);

/** Allowed MIME types for general file uploads (files + temp buckets). */
export const FILE_UPLOAD_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

/** Maximum file size in bytes for general uploads (50 MB). */
export const FILE_UPLOAD_MAX_SIZE_BYTES = 52_428_800;

/** Maps MIME types to file extensions (SSoT for path generation). */
export const MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

/** Maps MIME types to human-readable labels (SSoT for UI display). */
export const MIME_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
};
