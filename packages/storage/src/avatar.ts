"use client";

/**
 * Avatar upload adapter.
 * Adapter 1 of the two-adapters storage module (ADR-0080 two-adapters rule).
 * Sibling: packages/storage/src/file.ts (Adapter 2).
 *
 * Cross-reference: when fixing a bug or adding a lesson here, check if the same
 * fix applies to file.ts. Both adapters share the same _internal utilities so
 * most fixes propagate automatically.
 *
 * Storage uploads go directly through supabase.storage from the client.
 * This is the Supabase Storage RLS pattern: bucket policies on storage.objects
 * enforce that a user can only write to {auth.uid()}/* unless public.is_admin().
 * This is NOT a license to use supabase.from() for base tables from the client.
 * See: agent-os/standards/supabase/storage-rls-exception.md (or the squashed
 * baseline migration for the bucket policies).
 */

import { createClient } from "@pareto/db";
import { AVATARS_BUCKET, UPSERT_CACHE_CONTROL } from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { toUploadUserMessage } from "./_internal/error-messages";
import { withUploadTimeout } from "./_internal/timeout";

const AVATAR_MAX_DIMENSION = 400;
const UPLOAD_TIMEOUT_MS = 30_000;

/**
 * Compresses and uploads the user's avatar.
 * Returns the storage path (e.g., "userId/avatar.webp").
 *
 * Throws with a user-friendly message on any failure.
 */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  await validateImageMagicBytes(file);

  const compressed = await compressImage(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: AVATAR_MAX_DIMENSION,
    fileType: "image/webp",
  });

  const path = `${userId}/avatar.webp`;
  const supabase = createClient();

  const upload = supabase.storage.from(AVATARS_BUCKET).upload(path, compressed, {
    upsert: true,
    contentType: "image/webp",
    // L2: 60s cache for upsert. Default 3600s causes stale avatar display for
    // up to an hour after an upsert. See commits 7acf28c, 0ebd99d.
    cacheControl: UPSERT_CACHE_CONTROL,
  });

  const { error } = await withUploadTimeout(upload, UPLOAD_TIMEOUT_MS);

  if (error) {
    throw new Error(toUploadUserMessage(error));
  }

  return path;
}

/**
 * Returns the public URL for an avatar path. Synchronous — no network roundtrip.
 * The avatars bucket is public (see migration 20260511044515_avatars_bucket_public).
 * RLS on storage.objects still enforces WHO can write; reads are unauthenticated.
 */
export function getPublicAvatarUrl(path: string): string {
  const supabase = createClient();
  return supabase.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** @deprecated Avatars bucket is public; use getPublicAvatarUrl instead. Kept for tests. */
export async function getClientSignedUrl(path: string): Promise<string | null> {
  return getPublicAvatarUrl(path);
}

// Avatar files are preserved in storage by design. Callers set avatar_url to null via RPC.
