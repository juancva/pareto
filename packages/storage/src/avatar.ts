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
const UNSAVED_AVATAR_GRACE_MS = 10 * 60_000;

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

interface UnusedAvatars {
  userId: string;
  savedPath: string | null;
  replacedUrl: string | null;
  readSavedUrl: () => Promise<string | null>;
}

export async function removeUnusedAvatars({
  userId,
  savedPath,
  replacedUrl,
  readSavedUrl,
}: UnusedAvatars): Promise<void> {
  const { data: files, error } = await client().storage.from(AVATARS_BUCKET).list(userId);
  if (error) throw toAppError(error);

  const unsavedSince = Date.now() - UNSAVED_AVATAR_GRACE_MS;
  const unused = files
    .map(({ name, created_at }) => ({ path: `${userId}/${name}`, created_at }))
    .filter(({ path }) => path !== savedPath)
    .filter(
      ({ path, created_at }) =>
        isUrlOf(path, replacedUrl) || (created_at && Date.parse(created_at) < unsavedSince),
    )
    .map(({ path }) => path);
  if (unused.length === 0 || !isUrlOf(savedPath, await readSavedUrl())) return;
  await removeAvatars(unused);
}

export async function removeUnsavedAvatar(
  path: string,
  readSavedUrl: () => Promise<string | null>,
): Promise<void> {
  if (!isUrlOf(path, await readSavedUrl())) await removeAvatars([path]);
}

function isUrlOf(path: string | null, url: string | null): boolean {
  if (path === null || url === null) return path === url;
  return url.split("?")[0] === getPublicAvatarUrl(path);
}

async function removeAvatars(paths: string[]): Promise<void> {
  const { error } = await client().storage.from(AVATARS_BUCKET).remove(paths);
  if (error) throw toAppError(error);
}

export function getPublicAvatarUrl(path: string): string {
  return client().storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}
