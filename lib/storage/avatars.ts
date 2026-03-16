import imageCompression from "browser-image-compression";
import { createClient } from "@/lib/supabase/client";

const BUCKET = "avatars";
const MAX_SIZE_MB = 1;
const MAX_DIMENSION = 1200;

/** Compresses and uploads the current user's avatar, returning the public URL. */
export async function uploadAvatar(file: File): Promise<string> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const compressed = await imageCompression(file, {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_DIMENSION,
    useWebWorker: true,
    fileType: "image/webp",
  });

  const path = `${user.id}/avatar.webp`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, compressed, {
      upsert: true,
      contentType: "image/webp",
    });

  if (error) throw error;

  return getAvatarPublicUrl(user.id);
}

/** No-op on storage — file is preserved. Caller sets avatar_url to null via RPC. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function removeAvatar(_userId: string): Promise<void> {}

/** Returns the public URL for a user's avatar. */
export function getAvatarPublicUrl(userId: string): string {
  const supabase = createClient();
  const { data } = supabase.storage
    .from(BUCKET)
    .getPublicUrl(`${userId}/avatar.webp`);
  return data.publicUrl;
}
