import { createClient } from "@repo/db";
import type { ParetoClient } from "@repo/db/types";
import {
  AVATARS_BUCKET,
  UPSERT_CACHE_CONTROL,
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
  UPLOAD_TIMEOUT_MIN_MS,
} from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { toUploadUserMessage } from "./_internal/error-messages";
import { withUploadTimeout } from "./_internal/timeout";
import { withRetry, defaultShouldRetryUpload } from "./_internal/with-retry";
import { logStorageOperation, extractStatusCode } from "./_internal/log-storage-operation";

const AVATAR_MAX_DIMENSION = 400;

function client(): ParetoClient {
  return createClient();
}

export async function uploadAvatar(file: File, userId: string): Promise<string> {
  const {
    data: { session },
  } = await client().auth.getSession();
  if (!session?.access_token) {
    throw new Error("Session expired. Please sign in again.");
  }

  await validateImageMagicBytes(file);

  const compressed = await compressImage(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: AVATAR_MAX_DIMENSION,
    fileType: "image/webp",
  });

  const path = `${userId}/avatar.webp`;

  const startedAt = Date.now();
  let uploadResult: { error: unknown };
  try {
    uploadResult = await withRetry(
      () =>
        withUploadTimeout(
          (_signal) =>
            client().storage.from(AVATARS_BUCKET).upload(path, compressed, {
              upsert: true,
              contentType: "image/webp",
              cacheControl: UPSERT_CACHE_CONTROL,
            }),
          UPLOAD_TIMEOUT_MIN_MS,
        ),
      {
        maxAttempts: UPLOAD_MAX_RETRIES + 1,
        delaysMs: UPLOAD_RETRY_DELAYS_MS,
        shouldRetry: defaultShouldRetryUpload,
      },
    );
  } catch (err) {
    logStorageOperation(client(), "avatar_upload", {
      success: false,
      statusCode: extractStatusCode(err),
      durationMs: Date.now() - startedAt,
    });
    throw err;
  }

  const { error } = uploadResult;
  logStorageOperation(client(), "avatar_upload", {
    success: !error,
    statusCode: extractStatusCode(error),
    durationMs: Date.now() - startedAt,
  });

  if (error) {
    throw new Error(toUploadUserMessage(error));
  }

  return path;
}

export function getPublicAvatarUrl(path: string): string {
  return client().storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}
