import { MIME_EXTENSIONS } from "../../../../supabase/functions/_shared/storage-constants";

export { FILE_UPLOAD_MAX_SIZE_BYTES } from "../../../../supabase/functions/_shared/storage-constants";

export const AVATARS_BUCKET = "avatars";
export const FILES_BUCKET = "files";

export const FILE_UPLOAD_MIME_TYPES = Object.keys(MIME_EXTENSIONS);

export const AVATAR_CACHE_CONTROL = "60";

export const UPLOAD_MAX_RETRIES = 2;
export const UPLOAD_RETRY_DELAYS_MS = [1000, 3000] as const;

export const UPLOAD_TIMEOUT_MIN_MS = 30_000;
export const UPLOAD_TIMEOUT_MAX_MS = 300_000;
