"use client";

// Storage uploads go directly through supabase.storage from the client.
// This is the Supabase Storage RLS pattern: bucket policies on storage.objects
// (see squashed baseline + 20260510214510_admin_update_user_profile_and_avatar_storage_rls.sql)
// enforce that a user can only write to {auth.uid()}/* unless public.is_admin().
// This is NOT a license to use supabase.from() for base tables from the client.

import { createClient } from "@pareto/db";
import { AVATARS_BUCKET } from "@/lib/storage/constants";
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

/** Compresses and uploads the user's avatar, returning the storage path. */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  await validateImageMagicBytes(file);
  const supabase = createClient();

  const { default: imageCompression } = await import("browser-image-compression");

  // useWebWorker: false — symptomatic workaround. With useWebWorker: true the
  // compression promise never resolves when invoked from inside a Radix Dialog
  // portal (admin Edit user). CSP is not the cause (worker-src 'self' blob: is
  // present in next.config.ts). Suspected: Next.js Turbopack worker chunking +
  // dynamic import. Main-thread compression of a 400px webp from <5MB input is
  // ~300-800ms on desktop, up to 2-4s on low-end mobile. Tracked as DEBT.
  const compressed = await imageCompression(file, {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_DIMENSION,
    useWebWorker: false,
    fileType: "image/webp",
  });

  if (compressed.size === 0) {
    throw new Error("Image compression produced an empty file");
  }

  const path = `${userId}/avatar.webp`;

  const { error } = await supabase.storage.from(AVATARS_BUCKET).upload(path, compressed, {
    upsert: true,
    contentType: "image/webp",
    // 60s cache so other tabs / next page-load see the new avatar within a
    // minute. Default 3600s causes browsers to serve stale upserted avatars
    // for up to an hour. Reviewers: see code-review Should-fix #2 (ADR-0087 PR).
    cacheControl: "60",
  });

  if (error) throw error;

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
