/**
 * Avatar upload adapter (React Native).
 * Sibling of avatar.ts (web). Metro resolves this file on RN automatically.
 *
 * Why a separate file: supabase-js .upload() on Hermes serializes the File
 * payload as JSON (0-byte uploads). We use fetch + FormData { uri, name, type }
 * which RN's fetch handles as a real multipart upload with actual file bytes.
 * The exported interface matches avatar.ts (web) exactly so callers import from
 * @pareto/storage without any platform branching.
 *
 * Magic-byte validation is skipped here: RN assets are identified by URI, not
 * byte stream. Picker-side MIME filtering (expo-image-picker) is the equivalent
 * client-side gate, and RLS on storage.objects is the authoritative boundary.
 * See: agent-os/standards/supabase/storage-rls-exception.md
 *
 * Cross-references:
 *   - ADR-0090 two-adapters rule: when fixing a bug here, check avatar.ts (web)
 *   - DEBT-013: compress-image.native.ts is currently a stub (returns File
 *     unchanged). When expo-image-manipulator lands, compression will activate
 *     automatically — no changes needed in this file.
 *   - DEBT-014 (resolved 2026-05-19): mobile now uses the shared package
 *     instead of an inline fetch in apps/mobile.
 */

import { createClient } from "@pareto/db";
import {
  AVATARS_BUCKET,
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
} from "./_internal/constants";
import { compressImage } from "./_internal/compress-image";
import { toUploadUserMessage } from "./_internal/error-messages";
import { withUploadTimeout } from "./_internal/timeout";
import { withRetry, defaultShouldRetryUpload } from "./_internal/with-retry";

const AVATAR_MAX_DIMENSION = 400;
const UPLOAD_TIMEOUT_MS = 30_000;

/**
 * Compresses (stub for now — DEBT-013) and uploads the user's avatar via the
 * Supabase Storage REST API using FormData + fetch (Hermes-safe).
 * Returns the storage path (e.g., "userId/avatar.webp").
 *
 * Throws with a user-friendly message on any failure.
 */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  // Compression: currently a no-op stub on native (DEBT-013). When
  // expo-image-manipulator is wired up in compress-image.native.ts,
  // this call will transparently apply maxSizeMB + maxWidthOrHeight.
  const compressed = await compressImage(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: AVATAR_MAX_DIMENSION,
    fileType: "image/webp",
  });

  // Stable path: one object per user. upsert:true (x-upsert header) overwrites
  // in-place. Mirrors web adapter behavior — no orphan growth.
  const path = `${userId}/avatar.webp`;

  const client = createClient();
  const {
    data: { session },
  } = await client.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Session expired. Please sign in again.");
  }

  // Supabase URL comes from process.env (validated at app startup by env.ts).
  // We read from env directly — cheaper than reaching into the client object's
  // private supabaseUrl property, and avoids coupling to supabase-js internals.
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error(
      "[pareto/storage] Missing EXPO_PUBLIC_SUPABASE_URL. Ensure env.ts is imported before any upload call.",
    );
  }

  // The uri for a compressed File from the stub is the original asset.uri.
  // When DEBT-013 ships an expo-image-manipulator implementation, it will
  // return a File-like with uri pointing to the manipulated temp file.
  // We cast via unknown to satisfy TypeScript: RN's FormData accepts
  // { uri, name, type } where web expects a Blob.
  const assetUri = (compressed as unknown as { uri?: string }).uri ?? compressed.name;

  await withRetry(
    async () => {
      const formData = new FormData();
      formData.append("file", {
        uri: assetUri,
        name: "avatar.webp",
        type: "image/webp",
      } as unknown as Blob);

      const res = await withUploadTimeout(
        fetch(`${supabaseUrl}/storage/v1/object/${AVATARS_BUCKET}/${path}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            // x-upsert overwrites the existing object without creating a new
            // version row. Required so the user has at most one avatar object.
            "x-upsert": "true",
          },
          body: formData,
        }),
        UPLOAD_TIMEOUT_MS,
      );

      if (!res.ok) {
        // Parse error body for better classification by toUploadUserMessage.
        const body = await res.json().catch(() => ({ message: "Upload failed" }));
        throw Object.assign(new Error(body.message ?? "Upload failed"), {
          status: res.status,
        });
      }
    },
    {
      maxAttempts: UPLOAD_MAX_RETRIES + 1,
      delaysMs: UPLOAD_RETRY_DELAYS_MS,
      shouldRetry: defaultShouldRetryUpload,
    },
  );

  return path;
}

/**
 * Returns the public URL for an avatar path. Synchronous — no network round-trip.
 * The avatars bucket is public (ADR-0087). RLS still enforces write access.
 * Interface is identical to web getPublicAvatarUrl.
 */
export function getPublicAvatarUrl(path: string): string {
  return createClient().storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}
