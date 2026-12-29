import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import type { DbClient } from "@repo/db/types";
import { UPLOAD_TIMEOUT_MIN_MS } from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { sendUpload } from "./_internal/send-upload";

const AVATAR_MAX_DIMENSION = 400;
const AVATAR_CACHE_SECONDS = "60";
const UNSAVED_AVATAR_GRACE_MS = 10 * 60_000;

function client(): DbClient {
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

  const photo = await compressImage(file, AVATAR_MAX_DIMENSION);
  const extension = photo.type.replace("image/", "");
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;

  try {
    await sendUpload(
      () =>
        client().storage.from(STORAGE_BUCKETS.AVATARS).upload(path, photo, {
          upsert: false,
          contentType: photo.type,
          cacheControl: AVATAR_CACHE_SECONDS,
        }),
      UPLOAD_TIMEOUT_MIN_MS,
    );
  } catch (error) {
    throw toAppError(error);
  }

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
  const { data: files, error } = await client().storage.from(STORAGE_BUCKETS.AVATARS).list(userId);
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
  return url.split("?")[0] === getPublicStorageUrl(client(), STORAGE_BUCKETS.AVATARS, path);
}

async function removeAvatars(paths: string[]): Promise<void> {
  const { error } = await client().storage.from(STORAGE_BUCKETS.AVATARS).remove(paths);
  if (error) throw toAppError(error);
}
