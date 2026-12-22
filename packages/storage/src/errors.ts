export const VALIDATION_ERROR_PREFIXES: readonly string[] = [
  "This file type is not supported.",
  "File is empty.",
  "File must be smaller than",
  "The compressed image format is not allowed. Disable compressIfImage or include image/webp in `mime`.",
] as const;

export const UPLOAD_USER_FACING_MESSAGES: readonly string[] = [
  "Session expired. Please sign in again.",
  "File is not a valid image. Accepted formats: JPEG, PNG, WebP, GIF.",
  "Image compression produced an empty file.",
  "You don't have permission to perform this action.",
  "Storage is unavailable. Please try again later.",
  "The file is too large. Please use a smaller file.",
  "Network error. Check your connection and try again.",
  "The upload timed out. Please try again.",
  "Upload failed. Please try again.",
] as const;

export function getUploadErrorMessage(
  err: unknown,
  fallback = "Upload failed. Please try again.",
): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const msg = err.message;
  if ((UPLOAD_USER_FACING_MESSAGES as readonly string[]).includes(msg)) return msg;
  if (VALIDATION_ERROR_PREFIXES.some((prefix) => msg.startsWith(prefix))) return msg;
  return fallback;
}
