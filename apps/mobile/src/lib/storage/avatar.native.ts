/**
 * Mobile avatar picker — picker logic only.
 *
 * Upload is delegated to @pareto/storage/avatar.native.ts, which handles
 * retry, timeout, compression (stub for now; DEBT-013), and session token
 * management internally. This file owns:
 *   - Media library permission request
 *   - expo-image-picker launch + aspect-crop
 *   - MIME validation (picker-side allowlist)
 *   - Client-side file size cap (5 MB)
 *   - Error formatting into AvatarPickResult
 *
 * Staged model (ADR-0120): tapping "Change photo" calls pickAvatar(), which
 * returns a local preview URI + the File-like object ready for upload. The
 * actual upload happens inside the form's Save handler via uploadAvatar().
 * pickAndUploadAvatar() is kept as a backward-compatible wrapper for any
 * callers outside the account screen.
 *
 * Removed in this refactor (2026-05-19 DEBT-014):
 *   - Direct fetch to Supabase Storage REST API
 *   - accessToken parameter (session managed by @pareto/storage internally)
 *   - Inline retry / timeout logic (owned by @pareto/storage)
 */
import * as ImagePicker from "expo-image-picker";

import { uploadAvatar } from "@pareto/storage";
import { reportError } from "@/lib/observability";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;

type AllowedMime = (typeof ALLOWED_MIME)[number];

/**
 * Holds a picked image that has not yet been uploaded.
 * fileForUpload is the File-like object uploadAvatar() accepts.
 * localUri is the device-local URI for immediate preview.
 */
export type AvatarStagedAsset = {
  /** File-like object ready for uploadAvatar() */
  fileForUpload: File;
  /** Local URI from expo-image-picker for immediate preview */
  localUri: string;
};

export type AvatarPickResult =
  | { ok: true; asset: AvatarStagedAsset }
  | { ok: false; error: string; cancelled?: boolean };

/** Legacy result type kept for pickAndUploadAvatar() callers. */
type AvatarUploadResult =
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
 * Prompt the user to pick an image and return the staged asset (local URI +
 * File-like object). Does NOT upload. Never throws.
 *
 * The caller decides WHEN to upload — typically inside the form's Save handler
 * so that pick + text edits are committed atomically.
 */
export async function pickAvatar(): Promise<AvatarPickResult> {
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
    const filename = `avatar.${ext}`;

    // Construct a File-like object that @pareto/storage/avatar.native.ts
    // accepts. The native adapter reads the `uri` field to build the FormData
    // multipart; `name` and `type` satisfy the File interface for TypeScript.
    const fileForUpload = {
      uri: asset.uri,
      name: filename,
      type: mime,
      size: asset.fileSize ?? 0,
    } as unknown as File;

    return { ok: true, asset: { fileForUpload, localUri: asset.uri } };
  } catch (err) {
    reportError(err, { scope: "avatar-upload" });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not select image.",
    };
  }
}

/**
 * Backward-compatible wrapper: pick then upload immediately.
 *
 * Prefer pickAvatar() + uploadAvatar() called from the form's Save handler
 * (staged model, ADR-0120). This wrapper is kept for any callers that need
 * the old fire-and-upload behavior.
 *
 * The accessToken parameter is removed: the shared adapter handles auth
 * internally via createClient().auth.getSession(). Callers that previously
 * threaded accessToken from useAuth() no longer need to do so.
 */
export async function pickAndUploadAvatar(userId: string): Promise<AvatarUploadResult> {
  const result = await pickAvatar();
  if (!result.ok) return result;
  try {
    const path = await uploadAvatar(result.asset.fileForUpload, userId);
    return { ok: true, url: path };
  } catch (err) {
    reportError(err, { scope: "avatar-upload" });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not upload image.",
    };
  }
}
