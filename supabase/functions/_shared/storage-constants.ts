/**
 * Storage allowlists shared across storage-* Edge Functions.
 *
 * Why this lives in _shared (not @pareto/storage):
 * Deno EFs cannot import from the monorepo's TS packages. The same
 * allowlist is mirrored in:
 *  - packages/storage/src/_internal/constants.ts (TS, client + future native)
 *  - supabase/migrations/.../is_valid_entity_type (SQL, last line of defense)
 *
 * Forks adding a new entity type must edit all three locations until a
 * codegen step closes the gap.
 */

// `avatars` is intentionally omitted: profile photos bypass this EF and go
// through the direct upload path in `packages/storage/src/avatar.ts`
// (per-user folder, single 5 MB image, no entity-type/MIME negotiation).
// Forks adding a new bucket here should keep this contract: anything in
// this set must accept the storage-create-upload-url EF rate-limit + DB
// row creation flow.
export const ALLOWED_UPLOAD_BUCKETS = new Set(["files", "temp"]);

export const ALLOWED_ENTITY_TYPES = new Set([
  "general",
  "documents",
  "invoices",
  "receipts",
  "avatars",
  "attachments",
]);

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export const MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

export const FILE_UPLOAD_MAX_SIZE_BYTES = 52_428_800; // 50 MB

/**
 * Upload timeout bounds (mirrors packages/storage/src/_internal/constants.ts).
 * ADR-0080 two-adapters rule: both adapters must keep these values in sync.
 */
export const UPLOAD_TIMEOUT_MIN_MS = 30_000; // 30 s
export const UPLOAD_TIMEOUT_MAX_MS = 300_000; // 5 min
