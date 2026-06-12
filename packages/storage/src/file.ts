/**
 * File upload adapter (Adapter 2 of the two-adapters storage module).
 * Sibling: packages/storage/src/avatar.ts (Adapter 1; has avatar.native.ts).
 *
 * PLATFORM (ARCH-S4-C01): this module is WEB-ONLY. It depends on the Web File
 * API (`file.slice().arrayBuffer()` in validate-image.ts magic-byte check) and
 * has no .native.ts sibling yet. React Native's `expo-image-picker` returns
 * `{uri, name, type}` asset objects cast as File; calling `.slice()` on those
 * throws a runtime error under Hermes.
 *
 * Today no mobile screen consumes this adapter; only `uploadAvatar` is mobile-
 * safe (it has `avatar.native.ts`). When the first mobile feature needs
 * generic file uploads, create `file.native.ts` with the Hermes-safe
 * `fetch + FormData` pattern from `avatar.native.ts` and split
 * `validate-image.ts` into `.web.ts` / `.native.ts`.
 *
 * Mobile callers MUST import only `uploadAvatar`. Importing `uploadFile`,
 * `linkFile`, or `deleteFile` from `apps/mobile/` will compile but crash at
 * runtime on Hermes. The package.json exports do not restrict at build time
 * yet (would break web tree-shaking).
 *
 * Cross-reference: when fixing a bug or adding a lesson here, check if the
 * same fix applies to avatar.ts. Both adapters share the same _internal
 * utilities so most fixes propagate automatically (ADR-0080 two-adapters rule).
 *
 * Storage uploads go directly through supabase.storage from the client
 * (signed URL pattern). This is NOT a license to use supabase.from() for base
 * tables. The signed URL comes from the storage-create-upload-url Edge Function
 * which enforces auth + validation on the server side.
 *
 * supabase.storage.uploadToSignedUrl is a direct Storage API call (not a base
 * table query), so it does not violate the "no supabase.from() from frontend"
 * rule. The RLS on storage.objects enforces who can write.
 * See: .claude/skills/project-standards/reference/supabase-rpc-rls.md
 */

import { createClient } from "@repo/db";
import {
  FILES_BUCKET,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  FILE_UPLOAD_MIME_TYPES,
} from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { toUploadUserMessage } from "./_internal/error-messages";
import { withUploadTimeout } from "./_internal/timeout";
import { withRetry, defaultShouldRetryUpload } from "./_internal/with-retry";
import {
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
  UPLOAD_TIMEOUT_MIN_MS,
  UPLOAD_TIMEOUT_MAX_MS,
} from "./_internal/constants";
import { unwrapEnvelopeOrThrow } from "./_internal/types";

/**
 * Dynamic timeout: 30 s floor, ~1 s per KB for large files (mobile slow-link),
 * capped at 5 min so the browser tab never hangs indefinitely.
 */
function uploadTimeoutMs(fileSizeBytes: number): number {
  return Math.min(UPLOAD_TIMEOUT_MAX_MS, Math.max(UPLOAD_TIMEOUT_MIN_MS, fileSizeBytes / 1_000));
}

export interface FileUploadResult {
  fileId: string;
  path: string;
}

export interface UploadFileOptions {
  /** Storage bucket. Defaults to "files". */
  bucket?: "files" | "temp";
  /** Allowed MIME types. Defaults to FILE_UPLOAD_MIME_TYPES. */
  mime?: readonly string[];
  /** Max file size in bytes. Defaults to FILE_UPLOAD_MAX_SIZE_BYTES. */
  maxSize?: number;
  /** Compress if image (JPEG/PNG/WebP). Defaults to true. */
  compressIfImage?: boolean;
  /** Entity type for path generation (e.g. "documents", "invoices"). */
  entityType?: string;
}

function isImageMime(mime: string): boolean {
  return mime.startsWith("image/");
}

/**
 * Uploads a file via the two-phase signed-URL flow.
 * Phase 1: storage-create-upload-url EF (validation + signed URL + DB row)
 * Phase 2: supabase.storage.uploadToSignedUrl (direct to Storage)
 *
 * Caller responsibility: invoke from a Client Component. This function relies on
 * browser APIs (File.slice, ArrayBuffer) and reads the browser auth session.
 *
 * Returns { fileId, path } on success. Throws with a user-friendly message on failure.
 */
export async function uploadFile(
  file: File,
  opts?: UploadFileOptions,
): Promise<FileUploadResult> {
  const bucket = opts?.bucket ?? FILES_BUCKET;
  const allowedMime = opts?.mime ?? FILE_UPLOAD_MIME_TYPES;
  const maxSize = opts?.maxSize ?? FILE_UPLOAD_MAX_SIZE_BYTES;
  const compressIfImage = opts?.compressIfImage ?? true;
  const entityType = opts?.entityType;

  // Client-side validation (fast fail before any network call)
  if (!allowedMime.includes(file.type as (typeof FILE_UPLOAD_MIME_TYPES)[number])) {
    throw new Error("This file type is not supported.");
  }
  if (file.size <= 0) {
    throw new Error("File is empty.");
  }
  if (file.size > maxSize) {
    const maxMB = Math.round(maxSize / 1_048_576);
    throw new Error(`File must be smaller than ${maxMB} MB.`);
  }

  // Magic-byte validation for images (L5)
  if (isImageMime(file.type)) {
    await validateImageMagicBytes(file);
  }

  // Optional compression for images (L1: useWebWorker:false default).
  // compressImage forces image/webp output. If a caller narrows `mime` to
  // exclude webp, re-validate after compression so the rejection surfaces
  // client-side instead of from the Edge Function.
  let fileToUpload: File = file;
  if (compressIfImage && isImageMime(file.type)) {
    fileToUpload = await compressImage(file);
    if (!allowedMime.includes(fileToUpload.type as (typeof FILE_UPLOAD_MIME_TYPES)[number])) {
      throw new Error(
        "The compressed image format is not allowed. Disable compressIfImage or include image/webp in `mime`.",
      );
    }
  }

  const supabase = createClient();

  // Phase 1: get signed URL from Edge Function
  const createUrlFn = supabase.functions.invoke("storage-create-upload-url", {
    body: {
      bucket,
      fileName: fileToUpload.name,
      mimeType: fileToUpload.type,
      fileSize: fileToUpload.size,
      entityType,
    },
  });

  const timeout = uploadTimeoutMs(fileToUpload.size);
  // supabase.functions.invoke does not accept AbortSignal; signal unused here.
  const { data: urlData, error: urlError } = await withUploadTimeout(
    (_signal) => createUrlFn,
    timeout,
  );

  if (urlError) {
    throw new Error(toUploadUserMessage(urlError));
  }

  const envelope = unwrapEnvelopeOrThrow<{ token: string; path: string; fileId: string }>(
    urlData,
    "Could not prepare the upload.",
  );

  if (!envelope?.data?.token || !envelope.data.path || !envelope.data.fileId) {
    // Prefer the EF's error message when present (e.g. entity_type not allowlisted,
    // rate limited) over the generic fallback which hides the real cause.
    const efMessage = (urlData as { error?: { message?: string } } | null)?.error?.message;
    throw new Error(
      efMessage ? toUploadUserMessage(new Error(efMessage)) : "Could not prepare the upload. Please try again.",
    );
  }

  const { token, path, fileId } = envelope.data;

  // Phase 2: upload directly to Storage via signed URL.
  // Retry transient failures (network, 5xx, 408, 429) to match the prior
  // hook's behavior on flaky connections. Auth/validation errors surface
  // immediately. EF calls in Phase 1 are not retried (Supabase Functions
  // runtime handles its own transport retries and they are rate-limited).
  const { error: uploadError } = await withRetry(
    () =>
      withUploadTimeout(
        // supabase-js does not expose AbortSignal yet; timeout race only.
        (_signal) =>
          supabase.storage.from(bucket).uploadToSignedUrl(path, token, fileToUpload, {
            contentType: fileToUpload.type,
          }),
        timeout,
      ),
    {
      maxAttempts: UPLOAD_MAX_RETRIES + 1,
      delaysMs: UPLOAD_RETRY_DELAYS_MS,
      shouldRetry: defaultShouldRetryUpload,
    },
  );

  if (uploadError) {
    throw new Error(toUploadUserMessage(uploadError));
  }

  return { fileId, path };
}

/**
 * Links a previously uploaded file to an entity.
 * Calls the storage-confirm-file Edge Function.
 * Throws with a user-friendly message on failure.
 */
export async function linkFile(
  fileId: string,
  entity: { type: string; id: string },
): Promise<void> {
  const supabase = createClient();

  // supabase.functions.invoke does not accept AbortSignal; signal unused here.
  const { data, error } = await withUploadTimeout(
    (_signal) =>
      supabase.functions.invoke("storage-confirm-file", {
        body: { fileId, entityType: entity.type, entityId: entity.id },
      }),
    UPLOAD_TIMEOUT_MIN_MS,
  );

  if (error) {
    throw new Error(toUploadUserMessage(error));
  }

  unwrapEnvelopeOrThrow<Record<string, never>>(data, "Could not confirm the file.");
}

/**
 * Soft-deletes a file by ID.
 * Calls the storage-delete-file Edge Function.
 * Throws with a user-friendly message on failure.
 */
export async function deleteFile(fileId: string): Promise<void> {
  const supabase = createClient();

  // supabase.functions.invoke does not accept AbortSignal; signal unused here.
  const { data, error } = await withUploadTimeout(
    (_signal) =>
      supabase.functions.invoke("storage-delete-file", {
        body: { fileId },
      }),
    UPLOAD_TIMEOUT_MIN_MS,
  );

  if (error) {
    throw new Error(toUploadUserMessage(error));
  }

  unwrapEnvelopeOrThrow<Record<string, never>>(data, "Could not delete the file.");
}
