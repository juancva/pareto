/** Shared storage constants for client and server modules. */
export const AVATARS_BUCKET = "avatars";
export const FILES_BUCKET = "files";
export const TEMP_BUCKET = "temp";
export const SIGNED_URL_EXPIRY_SECONDS = 3600; // 1 hour (safe for account-page use; forks with strict access control should shorten)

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

/** Image compression options for browser-image-compression. */
export const IMAGE_COMPRESSION_OPTIONS = {
  maxSizeMB: 1,
  maxWidthOrHeight: 1920,
  useWebWorker: true,
  fileType: "image/webp" as const,
};

/** Maximum retry attempts for failed uploads. */
export const UPLOAD_MAX_RETRIES = 2;

/** Retry delays in milliseconds (index = attempt number). */
export const UPLOAD_RETRY_DELAYS_MS = [1000, 3000] as const;
