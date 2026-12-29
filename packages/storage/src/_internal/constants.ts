import { MIME_EXTENSIONS } from "../../../../supabase/functions/_shared/storage-constants";

export { FILE_UPLOAD_MAX_SIZE_BYTES } from "../../../../supabase/functions/_shared/storage-constants";

export const FILE_UPLOAD_MIME_TYPES = Object.keys(MIME_EXTENSIONS);

export const UPLOAD_TIMEOUT_MIN_MS = 30_000;
export const UPLOAD_TIMEOUT_MAX_MS = 300_000;
