import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { AVATARS_BUCKET, SIGNED_URL_EXPIRY_SECONDS } from "@/lib/storage/constants";

/** Returns a time-limited signed URL for displaying a user's avatar. Server-side only. */
export async function getAvatarSignedUrl(avatarPath: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(AVATARS_BUCKET)
    .createSignedUrl(avatarPath, SIGNED_URL_EXPIRY_SECONDS);

  if (error) {
    logError("storage.avatar.signed_url_failed", error.message, { avatarPath });
    return null;
  }
  return data.signedUrl;
}
