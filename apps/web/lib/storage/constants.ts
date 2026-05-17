// Re-export shim: constants moved to @pareto/storage for cross-platform sharing.
// All imports in apps/web continue to work transparently.
export {
  AVATARS_BUCKET,
  FILES_BUCKET,
  TEMP_BUCKET,
  SIGNED_URL_EXPIRY_SECONDS,
  ALLOWED_UPLOAD_BUCKETS,
  ALLOWED_ENTITY_TYPES,
  FILE_UPLOAD_MIME_TYPES,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  MIME_EXTENSIONS,
  MIME_LABELS,
  UPSERT_CACHE_CONTROL,
  IMAGE_COMPRESSION_OPTIONS,
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
} from "@pareto/storage/internal/constants";
