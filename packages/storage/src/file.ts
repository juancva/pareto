import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { callStorageFunction } from "./_internal/call-storage-function";
import {
  FILES_BUCKET,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  FILE_UPLOAD_MIME_TYPES,
  UPLOAD_TIMEOUT_MIN_MS,
  UPLOAD_TIMEOUT_MAX_MS,
} from "./_internal/constants";
import { validateImageMagicBytes } from "./_internal/validate-image";
import { compressImage } from "./_internal/compress-image";
import { sendUpload } from "./_internal/send-upload";

const BYTES_PER_MB = 1_048_576;

function uploadTimeoutMs(fileSizeBytes: number): number {
  return Math.min(UPLOAD_TIMEOUT_MAX_MS, Math.max(UPLOAD_TIMEOUT_MIN_MS, fileSizeBytes / 1_000));
}

export interface FileUploadResult {
  fileId: string;
  path: string;
}

export interface UploadFileOptions {
  bucket?: "files" | "temp";
  mime?: readonly string[];
  maxSize?: number;
  compressIfImage?: boolean;
  entityType?: string;
}

function isImage(file: File): boolean {
  return file.type.startsWith("image/");
}

function assertAllowedType(file: File, allowedMime: readonly string[]): void {
  if (!allowedMime.includes(file.type)) throw new AppError("file_type_unsupported");
}

async function assertUploadable(
  file: File,
  allowedMime: readonly string[],
  maxSize: number,
): Promise<void> {
  assertAllowedType(file, allowedMime);
  if (file.size <= 0) throw new AppError("file_empty");
  if (file.size > maxSize) {
    throw new AppError("file_over_limit", {
      values: { maxMb: Math.round(maxSize / BYTES_PER_MB) },
    });
  }
  if (isImage(file)) await validateImageMagicBytes(file);
}

export async function uploadFile(
  file: File,
  {
    bucket = FILES_BUCKET,
    mime = FILE_UPLOAD_MIME_TYPES,
    maxSize = FILE_UPLOAD_MAX_SIZE_BYTES,
    compressIfImage = true,
    entityType,
  }: UploadFileOptions = {},
): Promise<FileUploadResult> {
  await assertUploadable(file, mime, maxSize);

  const fileToUpload = compressIfImage && isImage(file) ? await compressImage(file) : file;
  assertAllowedType(fileToUpload, mime);

  const target = await callStorageFunction<{ token: string; path: string; fileId: string }>(
    "storage-create-upload-url",
    {
      bucket,
      fileName: fileToUpload.name,
      mimeType: fileToUpload.type,
      fileSize: fileToUpload.size,
      entityType,
    },
    uploadTimeoutMs(fileToUpload.size),
  );
  if (!target?.token || !target.path || !target.fileId) {
    throw new AppError("unexpected", { cause: new Error("Upload URL answer is incomplete") });
  }

  await sendUpload(
    () =>
      createClient()
        .storage.from(bucket)
        .uploadToSignedUrl(target.path, target.token, fileToUpload, {
          contentType: fileToUpload.type,
        }),
    uploadTimeoutMs(fileToUpload.size),
  ).catch((error: unknown) => {
    throw toAppError(error);
  });
  return { fileId: target.fileId, path: target.path };
}

export async function linkFile(
  fileId: string,
  entity: { type: string; id: string },
): Promise<void> {
  await callStorageFunction(
    "storage-confirm-file",
    { fileId, entityType: entity.type, entityId: entity.id },
    UPLOAD_TIMEOUT_MIN_MS,
  );
}

export async function deleteFile(fileId: string): Promise<void> {
  await callStorageFunction("storage-delete-file", { fileId }, UPLOAD_TIMEOUT_MIN_MS);
}
