import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import type { ParetoClient } from "@repo/db/types";
import { AVATARS_BUCKET, AVATAR_CACHE_CONTROL, UPLOAD_TIMEOUT_MIN_MS } from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { sendUpload } from "./_internal/send-upload";
import {
  logStorageOperation,
  extractStatusCode,
  type ReportLogFailure,
} from "./_internal/log-storage-operation";

const AVATAR_MAX_DIMENSION = 400;

function client(): ParetoClient {
  return createClient();
}

export async function uploadAvatar(
  file: File,
  userId: string,
  reportLogFailure: ReportLogFailure,
): Promise<string> {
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

  const path = `${userId}/${crypto.randomUUID()}.webp`;

  const startedAt = Date.now();
  const logOutcome = (error: unknown) =>
    void logStorageOperation(
      client(),
      "avatar_upload",
      {
        success: !error,
        statusCode: extractStatusCode(error),
        durationMs: Date.now() - startedAt,
      },
      reportLogFailure,
    );

  try {
    await sendUpload(
      () =>
        client().storage.from(AVATARS_BUCKET).upload(path, compressed, {
          upsert: false,
          contentType: "image/webp",
          cacheControl: AVATAR_CACHE_CONTROL,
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

export async function removeOlderAvatars(userId: string, savedPath: string): Promise<void> {
  const bucket = client().storage.from(AVATARS_BUCKET);
  const { data: files, error: listError } = await bucket.list(userId);
  if (listError) throw toAppError(listError);

  const pathOf = (file: { name: string }) => `${userId}/${file.name}`;
  const savedAt = files.find((file) => pathOf(file) === savedPath)?.created_at;
  if (!savedAt) return;

  const older = files.filter(({ created_at }) => created_at && created_at < savedAt).map(pathOf);
  if (older.length === 0) return;
  const { error } = await bucket.remove(older);
  if (error) throw toAppError(error);
}

export function getPublicAvatarUrl(path: string): string {
  return client().storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}
