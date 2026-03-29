"use client";

import { createClient } from "@/lib/supabase/client";

const BUCKET = "avatars";
const MAX_SIZE_MB = 1;
const MAX_DIMENSION = 400;

/** Compresses and uploads the user's avatar, returning the public URL. */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  const supabase = createClient();

  const { default: imageCompression } = await import("browser-image-compression");
  const compressed = await imageCompression(file, {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_DIMENSION,
    useWebWorker: true,
    fileType: "image/webp",
  });

  if (compressed.size === 0) {
    throw new Error("Image compression produced an empty file");
  }

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(`${userId}/avatar.webp`, compressed, {
      upsert: true,
      contentType: "image/webp",
    });

  if (error) throw error;

  return getAvatarPublicUrl(userId);
}

/** No-op on storage — file is preserved. Caller sets avatar_url to null via RPC. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function removeAvatar(_userId: string): Promise<void> {}

/** Returns the public URL for a user's avatar. */
export function getAvatarPublicUrl(userId: string): string {
  const supabase = createClient();
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(`${userId}/avatar.webp`);
  return data.publicUrl;
}
