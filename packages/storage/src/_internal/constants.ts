/** Shared storage constants for client and cross-platform modules. */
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

/** Image compression options for browser-image-compression.
 * useWebWorker:false — L1 lesson from avatar upload: workers hang inside Radix
 * Dialog portals (Next.js Turbopack + dynamic import interaction). Main-thread
 * compression of a 400px webp is 300-800ms on desktop, acceptable.
 * See commits 1c246c3, 7acf28c. */
export const IMAGE_COMPRESSION_OPTIONS = {
  maxSizeMB: 1,
  maxWidthOrHeight: 1920,
  // L1: useWebWorker:false required — web workers hang inside Radix Dialog
  // portals due to Next.js Turbopack worker chunking + dynamic import.
  // DO NOT change to true without verifying Dialog upload still works.
  useWebWorker: false,
  fileType: "image/webp" as const,
};

/** Maximum retry attempts for failed uploads. */
export const UPLOAD_MAX_RETRIES = 2;

/** Retry delays in milliseconds. Must have exactly UPLOAD_MAX_RETRIES entries. */
export const UPLOAD_RETRY_DELAYS_MS = [1000, 3000] as const;
