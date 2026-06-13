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
 * See: .claude/skills/project-standards/reference/supabase-rpc-rls.md (or the squashed
 * baseline migration for the bucket policies).
 */

import { createClient } from "@repo/db";
import type { ParetoClient } from "@repo/db/types";
import {
  AVATARS_BUCKET,
  UPSERT_CACHE_CONTROL,
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
  UPLOAD_TIMEOUT_MIN_MS,
} from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { toUploadUserMessage } from "./_internal/error-messages";
import { withUploadTimeout } from "./_internal/timeout";
import { withRetry, defaultShouldRetryUpload } from "./_internal/with-retry";
import { logStorageOperation, extractStatusCode } from "./_internal/log-storage-operation";

const AVATAR_MAX_DIMENSION = 400;

function client(): ParetoClient {
  return createClient();
}

/**
 * Compresses and uploads the user's avatar.
 * Returns the storage path (e.g., "userId/avatar.webp").
 *
 * Caller responsibility: invoke from a Client Component. This function reads
 * the auth session and calls browser APIs (File, fetch via supabase-js).
 *
 * Throws with a user-friendly message on any failure.
 */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  // Session guard first: avoids paying compression cost for an unauthenticated caller.
  const {
    data: { session },
  } = await client().auth.getSession();
  if (!session?.access_token) {
    throw new Error("Session expired. Please sign in again.");
  }

  await validateImageMagicBytes(file);

  const compressed = await compressImage(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: AVATAR_MAX_DIMENSION,
    fileType: "image/webp",
  });

  const path = `${userId}/avatar.webp`;

  // Mirrors file.ts retry policy: transient network/5xx/408/429 errors
  // get a second and third chance; auth/validation errors surface immediately.
  // Required for parity (ADR-0080 two-adapters rule).
  // startedAt covers the full retry window: integration_logs.duration_ms is
  // "what the user waited on Storage", not per-attempt latency.
  const startedAt = Date.now();
  let uploadResult: { error: unknown };
  try {
    uploadResult = await withRetry(
      () =>
        withUploadTimeout(
          // supabase-js does not expose AbortSignal yet; signal unused here.
          (_signal) =>
            client().storage.from(AVATARS_BUCKET).upload(path, compressed, {
              upsert: true,
              contentType: "image/webp",
              // L2 cache-control: see UPSERT_CACHE_CONTROL constant for rationale.
              cacheControl: UPSERT_CACHE_CONTROL,
            }),
          UPLOAD_TIMEOUT_MIN_MS,
        ),
      {
        maxAttempts: UPLOAD_MAX_RETRIES + 1,
        delaysMs: UPLOAD_RETRY_DELAYS_MS,
        shouldRetry: defaultShouldRetryUpload,
      },
    );
  } catch (err) {
    // Thrown path (timeout / exhausted retries): log, then rethrow unchanged
    // so the caller-side error mapping (getUploadErrorMessage) keeps working.
    logStorageOperation(client(), "avatar_upload", {
      success: false,
      statusCode: extractStatusCode(err),
      durationMs: Date.now() - startedAt,
    });
    throw err;
  }

  const { error } = uploadResult;
  logStorageOperation(client(), "avatar_upload", {
    success: !error,
    statusCode: extractStatusCode(error),
    durationMs: Date.now() - startedAt,
  });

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
  return client().storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Avatar files are preserved in storage by design. Callers set avatar_url to null via RPC.
