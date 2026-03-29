"use client";

import { createClient } from "@/lib/supabase/client";

const BUCKET = "avatars";
const MAX_SIZE_MB = 1;
const MAX_DIMENSION = 400;

const MAGIC_BYTES: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "image/webp": [0x52, 0x49, 0x46, 0x46],
  "image/gif": [0x47, 0x49, 0x46],
};

async function validateImageMagicBytes(file: File): Promise<void> {
  const buffer = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const matchesPrefix = (magic: number[]) => magic.every((b, i) => bytes[i] === b);
  // WebP uses RIFF container: bytes 0-3 = "RIFF", bytes 8-11 = "WEBP"
  const isValid =
    matchesPrefix(MAGIC_BYTES["image/jpeg"]) ||
    matchesPrefix(MAGIC_BYTES["image/png"]) ||
    matchesPrefix(MAGIC_BYTES["image/gif"]) ||
    (matchesPrefix(MAGIC_BYTES["image/webp"]) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50);
  if (!isValid) {
    throw new Error("File is not a valid image. Accepted formats: JPEG, PNG, WebP, GIF.");
  }
}

/** Compresses and uploads the user's avatar, returning the public URL. */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  await validateImageMagicBytes(file);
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
