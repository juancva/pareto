/**
 * Avatar upload for Blueprint mobile.
 *
 * Picks an image via expo-image-picker, uploads it to the `avatars`
 * Supabase Storage bucket under `{userId}/avatar.{ext}`, and returns
 * the public URL. The caller is responsible for persisting the URL via
 * useUpdateProfile({ avatarUrl }).
 *
 * The bucket path matches the web app so both platforms share the same
 * RLS policy (already shipped in supabase/migrations).
 */
import { createClient } from "@blueprint/db";
import * as ImagePicker from "expo-image-picker";

import { reportError } from "@/lib/observability";

const BUCKET = "avatars";

export type AvatarPickResult =
  | { ok: true; url: string }
  | { ok: false; error: string; cancelled?: boolean };

function mimeToExt(mime?: string | null): string {
  if (!mime) return "jpg";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  return "jpg";
}

/**
 * Prompt the user to pick an image, upload it, return the public URL.
 * Never throws. Callers must call useUpdateProfile() with the url.
 */
export async function pickAndUploadAvatar(userId: string): Promise<AvatarPickResult> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return { ok: false, error: "Permission to access photos was denied." };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]) {
      return { ok: false, error: "Cancelled.", cancelled: true };
    }

    const asset = result.assets[0];
    const ext = mimeToExt(asset.mimeType);
    const path = `${userId}/avatar.${ext}`;

    // React Native fetch on a file:// URI returns a blob Supabase accepts.
    const response = await fetch(asset.uri);
    const blob = await response.blob();

    const supabase = createClient();
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, {
        contentType: asset.mimeType ?? "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      reportError(uploadError, { scope: "avatar-upload" });
      return { ok: false, error: uploadError.message };
    }

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    // Bust cache so the new image shows immediately.
    const url = `${data.publicUrl}?t=${Date.now()}`;
    return { ok: true, url };
  } catch (err) {
    reportError(err, { scope: "avatar-upload" });
    return { ok: false, error: "Could not upload image." };
  }
}
