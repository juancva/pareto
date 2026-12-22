export const AVATARS_BUCKET = "avatars";
export const FILES_BUCKET = "files";
export const TEMP_BUCKET = "temp";

export const ALLOWED_UPLOAD_BUCKETS = new Set([FILES_BUCKET, TEMP_BUCKET]);

export const ALLOWED_ENTITY_TYPES = new Set([
  "general",
  "documents",
  "invoices",
  "receipts",
  "avatars",
  "attachments",
]);

export const FILE_UPLOAD_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const FILE_UPLOAD_MAX_SIZE_BYTES = 52_428_800;

export const MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

export const AVATAR_CACHE_CONTROL = "60";

export const UPLOAD_MAX_RETRIES = 2;
export const UPLOAD_RETRY_DELAYS_MS = [1000, 3000] as const;

export const UPLOAD_TIMEOUT_MIN_MS = 30_000;
export const UPLOAD_TIMEOUT_MAX_MS = 300_000;
