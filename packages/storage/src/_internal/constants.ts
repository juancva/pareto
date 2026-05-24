/**
 * Shared storage constants for client and cross-platform modules.
 *
 * Two-adapters parity (ADR-0080): this file is the TypeScript half of a
 * cross-runtime pair. The Deno half lives at:
 *   supabase/functions/_shared/storage-constants.ts
 *
 * Keep both files in sync. Buckets, entity types, MIME allowlist, and size
 * cap MUST match. Drift between them produces a confused trust boundary
 * (client validates one set, Edge Function accepts another) and a security
 * landmine for forks. When adding or removing any value here, edit the Deno
 * file in the same commit. The SQL last-line-of-defense lives in:
 *   supabase/migrations/.../is_valid_entity_type
 *
 * Until a codegen step closes the gap, forks adding a new entity type or
 * MIME must edit all three locations.
 */
export const AVATARS_BUCKET = "avatars";
export const FILES_BUCKET = "files";
export const TEMP_BUCKET = "temp";
export const SIGNED_URL_EXPIRY_SECONDS = 3600; // 1 hour (safe for account-page use; forks with strict access control should shorten)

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

/**
 * Cache-control value for upsert uploads (avatars, file replacements).
 * L2 lesson from avatar upload: default 3600s causes browsers to serve stale
 * content for up to an hour after an upsert. 60s is short enough to be
 * unnoticeable for the user but still leverages browser caching between tabs.
 * See commits 7acf28c, 0ebd99d.
 */
export const UPSERT_CACHE_CONTROL = "60";

/**
 * Upload retry policy. Restored after ADR-0090 refactor inadvertently dropped
 * the prior hook's retry loop. Ported from apps/web/lib/storage/constants.ts
 * (pre-refactor) to preserve original transient-failure behavior.
 *
 * Semantics: number of RETRIES (additional attempts) after the initial try.
 * Total attempts = UPLOAD_MAX_RETRIES + 1. delaysMs length must equal
 * UPLOAD_MAX_RETRIES.
 */
export const UPLOAD_MAX_RETRIES = 2;
export const UPLOAD_RETRY_DELAYS_MS = [1000, 3000] as const;

/**
 * Upload timeout bounds.
 * MIN: floor used for short files and non-upload EF calls (link, delete).
 * MAX: ceiling for very large files on slow connections (~5 min) — prevents
 * an unbounded timeout from hanging the browser tab indefinitely.
 * SSoT: mirrors UPLOAD_TIMEOUT_MIN_MS / UPLOAD_TIMEOUT_MAX_MS in
 *   supabase/functions/_shared/storage-constants.ts (ADR-0080 two-adapters rule).
 */
export const UPLOAD_TIMEOUT_MIN_MS = 30_000; // 30 s
export const UPLOAD_TIMEOUT_MAX_MS = 300_000; // 5 min

