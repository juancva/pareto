import { createClient } from "@repo/db";
import { callFunction } from "@repo/db/call-function";
import { AppError, toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { z } from "zod/v4";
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
import { withUploadTimeout } from "./_internal/timeout";

const BYTES_PER_MB = 1_048_576;

const uploadTargetSchema = z.object({
  data: z.object({
    token: z.string().min(1),
    path: z.string().min(1),
    fileId: z.union([
      z.guid(),
      z.templateLiteral(["file_", z.guid()]).refine((value) => value === value.toLowerCase()),
    ]),
  }),
});

function uploadTimeoutMs(fileSizeBytes: number): number {
  return Math.min(UPLOAD_TIMEOUT_MAX_MS, Math.max(UPLOAD_TIMEOUT_MIN_MS, fileSizeBytes / 1_000));
}

export interface FileUploadResult {
  fileId: string;
  path: string;
}

export interface UploadFileOptions {
  entity: { type: string; id: string };
  bucket?: "files" | "temp";
  mime?: readonly string[];
  maxSize?: number;
  compressIfImage?: boolean;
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

const callStorageFunction = (name: string, body: Record<string, unknown>, timeoutMs: number) =>
  withUploadTimeout(() => callFunction(name, body), timeoutMs);

export async function uploadFile(
  file: File,
  {
    entity,
    bucket = FILES_BUCKET,
    mime = FILE_UPLOAD_MIME_TYPES,
    maxSize = FILE_UPLOAD_MAX_SIZE_BYTES,
    compressIfImage = true,
  }: UploadFileOptions,
): Promise<FileUploadResult> {
  await assertUploadable(file, mime, maxSize);

  const fileToUpload = compressIfImage && isImage(file) ? await compressImage(file) : file;
  assertAllowedType(fileToUpload, mime);

  const answer = await callStorageFunction(
    "storage-create-upload-url",
    {
      bucket,
      fileName: file.name,
      mimeType: fileToUpload.type,
      fileSize: fileToUpload.size,
      entityType: entity.type,
    },
    uploadTimeoutMs(fileToUpload.size),
  );
  const { data: target } = parseReply(uploadTargetSchema, answer, "storage-create-upload-url");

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

  await callStorageFunction(
    "storage-confirm-file",
    { fileId: target.fileId, entityType: entity.type, entityId: entity.id },
    UPLOAD_TIMEOUT_MIN_MS,
  );
  return { fileId: target.fileId, path: target.path };
}

export async function deleteFile(fileId: string): Promise<void> {
  await callStorageFunction("storage-delete-file", { fileId }, UPLOAD_TIMEOUT_MIN_MS);
}
