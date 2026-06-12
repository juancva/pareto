/**
 * Avatar upload adapter (React Native).
 * Sibling of avatar.ts (web). Metro resolves this file on RN automatically.
 *
 * Why a separate file: supabase-js .upload() on Hermes serializes the File
 * payload as JSON (0-byte uploads). We use fetch + FormData { uri, name, type }
 * which RN's fetch handles as a real multipart upload with actual file bytes.
 * The exported interface matches avatar.ts (web) exactly so callers import from
 * @repo/storage without any platform branching.
 *
 * Magic-byte validation is skipped here: RN assets are identified by URI, not
 * byte stream. Picker-side MIME filtering (expo-image-picker) is the equivalent
 * client-side gate, and RLS on storage.objects is the authoritative boundary.
 * See: .claude/skills/project-standards/reference/supabase-rpc-rls.md
 *
 * Cross-references:
 *   - ADR-0080 two-adapters rule: when fixing a bug here, check avatar.ts (web)
 *   - DEBT-013 (resolved 2026-05-19): real compression via expo-image-manipulator
 *     is active in compress-image.native.ts. maxSizeMB and maxWidthOrHeight are
 *     honored end-to-end.
 *   - DEBT-014 (resolved 2026-05-19): mobile now uses the shared package
 *     instead of an inline fetch in apps/mobile.
 */

import { createClient } from "@repo/db";
import {
  AVATARS_BUCKET,
  UPSERT_CACHE_CONTROL,
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
} from "./_internal/constants";
import { compressImage } from "./_internal/compress-image";
import { toUploadUserMessage } from "./_internal/error-messages";
import { withUploadTimeout } from "./_internal/timeout";
import { withRetry, defaultShouldRetryUpload } from "./_internal/with-retry";
import { logStorageOperation, extractStatusCode } from "./_internal/log-storage-operation";

const AVATAR_MAX_DIMENSION = 400;
const UPLOAD_TIMEOUT_MS = 30_000;

/**
 * Resolves the Supabase REST URL from the client object. supabase-js exposes
 * `supabaseUrl` as a public-looking instance property; accessing it via a
 * narrow cast keeps packages/storage free of `process.env` reads and keeps
 * the URL source in sync with whatever createClient() was constructed with.
 */
function getSupabaseUrl(client: ReturnType<typeof createClient>): string {
  const url = (client as unknown as { supabaseUrl?: string }).supabaseUrl;
  if (!url) {
    throw new Error(
      "[pareto/storage] Could not resolve Supabase URL from client. createClient() returned a client without a supabaseUrl property.",
    );
  }
  return url;
}

/**
 * Compresses and uploads the user's avatar via the Supabase Storage REST API
 * using FormData + fetch (Hermes-safe). Returns the storage path
 * (e.g., "userId/avatar.webp"). Throws with a user-friendly message on failure.
 */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  // Session guard first: avoids paying compression cost for an unauthenticated caller.
  const client = createClient();
  const {
    data: { session },
  } = await client.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Session expired. Please sign in again.");
  }

  // Compression: maxSizeMB + maxWidthOrHeight enforced end-to-end via
  // expo-image-manipulator (compress-image.native.ts, DEBT-013).
  const compressed = await compressImage(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: AVATAR_MAX_DIMENSION,
    fileType: "image/webp",
  });

  // Stable path: one object per user. upsert:true (x-upsert header) overwrites
  // in-place. Mirrors web adapter behavior — no orphan growth.
  const path = `${userId}/avatar.webp`;

  const supabaseUrl = getSupabaseUrl(client);

  // The compressed result is the manipulated temp URI; FormData { uri, name, type }
  // is the canonical RN multipart shape (see avatar.native.ts module header).
  const assetUri = (compressed as unknown as { uri?: string }).uri;
  if (!assetUri) {
    throw new Error(toUploadUserMessage(new Error("Compressed image is missing a URI.")));
  }

  // startedAt covers the full retry window (parity with avatar.ts web):
  // integration_logs.duration_ms is "what the user waited on Storage".
  const startedAt = Date.now();
  try {
    await withRetry(
      async () => {
        const formData = new FormData();
        formData.append("file", {
          uri: assetUri,
          name: "avatar.webp",
          type: "image/webp",
        } as unknown as Blob);

        // Pass fetch as a callback so the AbortController signal can be threaded
        // in when the Fetch API respects it on this RN runtime.
        const res = await withUploadTimeout<Response>(
          (signal) =>
            fetch(`${supabaseUrl}/storage/v1/object/${AVATARS_BUCKET}/${path}`, {
              method: "POST",
              headers: {
                // Do NOT log session.access_token. withRetry/reportError must not
                // capture this header into thrown errors.
                Authorization: `Bearer ${session.access_token}`,
                // x-upsert overwrites the existing object without creating a new
                // version row. Required so the user has at most one avatar object.
                "x-upsert": "true",
                // Cache-Control parity with avatar.ts (web sets via supabase-js).
                "Cache-Control": `max-age=${UPSERT_CACHE_CONTROL}`,
              },
              body: formData,
              signal,
            }),
          UPLOAD_TIMEOUT_MS,
        );

        if (!res.ok) {
          const body = await res.json().catch(() => ({ message: "Upload failed" }));
          // CRITICAL: sanitize via toUploadUserMessage so raw storage REST errors
          // (e.g., "new row violates row-level security policy") never reach the UI.
          // Parity with avatar.ts (web) via _internal/error-messages.
          const sanitized = toUploadUserMessage({ status: res.status, message: body.message });
          throw Object.assign(new Error(sanitized), { status: res.status });
        }
      },
      {
        maxAttempts: UPLOAD_MAX_RETRIES + 1,
        delaysMs: UPLOAD_RETRY_DELAYS_MS,
        shouldRetry: defaultShouldRetryUpload,
      },
    );
  } catch (err) {
    // Thrown path (HTTP failure / timeout / exhausted retries): log, then
    // rethrow unchanged so caller-side error mapping keeps working.
    logStorageOperation(client, "avatar_upload", {
      success: false,
      statusCode: extractStatusCode(err),
      durationMs: Date.now() - startedAt,
    });
    throw err;
  }

  logStorageOperation(client, "avatar_upload", {
    success: true,
    durationMs: Date.now() - startedAt,
  });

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
