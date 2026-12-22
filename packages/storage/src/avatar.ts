import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import type { ParetoClient } from "@repo/db/types";
import { AVATARS_BUCKET, UPSERT_CACHE_CONTROL, UPLOAD_TIMEOUT_MIN_MS } from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { sendUpload } from "./_internal/send-upload";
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
    throw new AppError("auth_required");
  }

  await validateImageMagicBytes(file);

  const compressed = await compressImage(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: AVATAR_MAX_DIMENSION,
    fileType: "image/webp",
  });

  const path = `${userId}/avatar.webp`;

  const startedAt = Date.now();
  const logOutcome = (error: unknown) =>
    logStorageOperation(client(), "avatar_upload", {
      success: !error,
      statusCode: extractStatusCode(error),
      durationMs: Date.now() - startedAt,
    });

  try {
    await sendUpload(
      () =>
        client().storage.from(AVATARS_BUCKET).upload(path, compressed, {
          upsert: true,
          contentType: "image/webp",
          cacheControl: UPSERT_CACHE_CONTROL,
        }),
      UPLOAD_TIMEOUT_MIN_MS,
    );
  } catch (error) {
    logOutcome(error);
    throw toAppError(error);
  }
  logOutcome(null);

  return path;
}

export function getPublicAvatarUrl(path: string): string {
  return client().storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}
