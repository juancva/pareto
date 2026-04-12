/**
 * Avatar upload for Blueprint mobile.
 *
 * Picks an image via expo-image-picker, uploads it to the `avatars`
 * Supabase Storage bucket under `{userId}/avatar-{timestamp}.{ext}`, and
 * returns the public URL. The caller is responsible for persisting the URL
 * via useUpdateProfile({ avatarUrl }).
 *
 * Implementation notes:
 *   - `fetch(file://).blob()` produces 0-byte uploads on Hermes/Android.
 *     We use FormData with `{ uri, name, type }`, which Supabase Storage
 *     accepts via the upload REST endpoint and uploads the actual bytes.
 *   - Filename includes a timestamp so each upload is a distinct object;
 *     this prevents stale CDN cache and lets the user revert by re-picking.
 *     The persisted URL is clean (no `?t=` cache-buster query).
 *   - Strict allowlist of MIME types and a 5 MB size cap.
 */
import * as ImagePicker from "expo-image-picker";

import { env } from "@/lib/env";
import { reportError } from "@/lib/observability";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;

type AllowedMime = (typeof ALLOWED_MIME)[number];

export type AvatarPickResult =
  | { ok: true; url: string }
  | { ok: false; error: string; cancelled?: boolean };

function normalizeMime(mime: string | null | undefined): AllowedMime | null {
  if (!mime) return null;
  const lower = mime.toLowerCase();
  if (lower === "image/jpg") return "image/jpeg";
  return (ALLOWED_MIME as readonly string[]).includes(lower) ? (lower as AllowedMime) : null;
}

function extFor(mime: AllowedMime): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

/**
 * Prompt the user to pick an image, upload it, return the public URL.
 * Never throws. Callers must call useUpdateProfile() with the url.
 */
export async function pickAndUploadAvatar(userId: string, accessToken: string): Promise<AvatarPickResult> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return { ok: false, error: "Permission to access photos was denied." };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]) {
      return { ok: false, error: "Cancelled.", cancelled: true };
    }

    const asset = result.assets[0];
    const mime = normalizeMime(asset.mimeType);
    if (!mime) {
      return { ok: false, error: "Only JPEG, PNG, or WEBP images are supported." };
    }
    if (asset.fileSize === 0) {
      return { ok: false, error: "Image is empty." };
    }
    if (asset.fileSize == null) {
      // iCloud-optimized photos may omit fileSize; allow but warn
      reportError(new Error("fileSize undefined; skipping client-side size check"), {
        scope: "avatar-upload",
      });
    } else if (asset.fileSize > MAX_BYTES) {
      return { ok: false, error: "Image is too large (max 5 MB)." };
    }

    const ext = extFor(mime);
    // S6: stable filename per user so each user has at most one object per
    // extension in the bucket (no orphan growth). `upsert: true` overwrites
    // the existing object in-place. The consumer (account.tsx) bumps an
    // `avatarVersion` key after save to force expo-image to re-fetch from CDN
    // without persisting a cache-buster query string to the database.
    const filename = `avatar.${ext}`;
    const path = `${userId}/${filename}`;

    // React Native upload: supabase-js `.upload()` with `{ uri, name, type }`
    // as a fake Blob serializes as JSON instead of sending file bytes.
    // Use the Storage REST API with FormData directly, which React Native's
    // fetch correctly handles as a multipart upload with real file bytes.
    const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL;

    // accessToken is provided by the caller from useAuth().session

    const formData = new FormData();
    // Supabase Storage REST accepts any field name; using "file" (not "")
    // avoids edge cases where RN FormData boundaries drop empty-name parts.
    formData.append("file", {
      uri: asset.uri,
      name: filename,
      type: mime,
    } as unknown as Blob);

    const uploadRes = await fetch(
      `${supabaseUrl}/storage/v1/object/avatars/${path}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "x-upsert": "true",
        },
        body: formData,
      },
    );

    if (!uploadRes.ok) {
      const uploadError = await uploadRes
        .json()
        .catch(() => ({ message: "Upload failed" }));
      reportError(uploadError, {
        scope: "avatar-upload",
        status: uploadRes.status,
      });
      switch (uploadRes.status) {
        case 401:
          return { ok: false, error: "Session expired. Please sign in again." };
        case 413:
          return { ok: false, error: "Image is too large (max 5 MB)." };
        case 415:
          return {
            ok: false,
            error: "Only JPEG, PNG, or WEBP images are supported.",
          };
        default:
          if (uploadRes.status >= 500) {
            return {
              ok: false,
              error: "Upload service is temporarily unavailable. Try again.",
            };
          }
          return {
            ok: false,
            error: "Could not upload image. Please try again.",
          };
      }
    }

    // Return the storage path, not the full public URL.
    // The RPC validates that avatar_url is a path (e.g., "uuid/avatar.webp"),
    // not a URL with protocol. The web app resolves the full URL at render time.
    return { ok: true, url: path };
  } catch (err) {
    reportError(err, { scope: "avatar-upload" });
    return { ok: false, error: "Could not upload image." };
  }
}
