import { createClient } from "@/lib/supabase/server";

const BUCKET = "avatars";
const SIGNED_URL_EXPIRY_SECONDS = 300; // 5 minutes

/** Returns a time-limited signed URL for displaying a user's avatar. Server-side only. */
export async function getAvatarSignedUrl(avatarPath: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(avatarPath, SIGNED_URL_EXPIRY_SECONDS);

  if (error) return null;
  return data.signedUrl;
}
