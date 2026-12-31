import { createClient } from "@repo/db";
import { callFunction } from "@repo/db/call-function";
import { AppError, toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { STORAGE_BUCKETS } from "@repo/db/storage";
import { z } from "zod/v4";
import {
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
const IMAGE_MAX_DIMENSION = 1920;
const SLOWEST_BYTES_PER_MS = 100;

const uploadTargetSchema = z.object({
  data: z.object({
    token: z.string().min(1),
    path: z.string().min(1),
    fileId: z.guid(),
  }),
});

function uploadTimeoutMs(fileSizeBytes: number): number {
  return Math.min(
    UPLOAD_TIMEOUT_MAX_MS,
    Math.max(UPLOAD_TIMEOUT_MIN_MS, fileSizeBytes / SLOWEST_BYTES_PER_MS),
  );
}

export interface FileUploadResult {
  fileId: string;
  path: string;
}

function isImage(file: File): boolean {
  return file.type.startsWith("image/");
}

function assertAllowedType(file: File): void {
  if (!FILE_UPLOAD_MIME_TYPES.includes(file.type)) throw new AppError("file_type_unsupported");
}

async function assertUploadable(file: File): Promise<void> {
  assertAllowedType(file);
  if (file.size <= 0) throw new AppError("file_empty");
  if (file.size > FILE_UPLOAD_MAX_SIZE_BYTES) {
    throw new AppError("file_over_limit", {
      values: { maxMb: Math.round(FILE_UPLOAD_MAX_SIZE_BYTES / BYTES_PER_MB) },
    });
  }
  if (isImage(file)) await validateImageMagicBytes(file);
}

async function smallestVersionOf(image: File): Promise<File> {
  const compressed = await compressImage(image, IMAGE_MAX_DIMENSION);
  return compressed.size > image.size ? image : compressed;
}

const callStorageFunction = (name: string, body: Record<string, unknown>, timeoutMs: number) =>
  withUploadTimeout((signal) => callFunction(name, body, signal), timeoutMs);

async function confirmUpload(fileId: string): Promise<void> {
  const { error } = await withUploadTimeout(
    async (signal) =>
      createClient().rpc("confirm_user_file", { p_file_id: fileId }).abortSignal(signal),
    UPLOAD_TIMEOUT_MIN_MS,
  );
  if (error) throw toAppError(error);
}

export async function uploadFile(file: File): Promise<FileUploadResult> {
  await assertUploadable(file);

  const fileToUpload = isImage(file) ? await smallestVersionOf(file) : file;
  assertAllowedType(fileToUpload);

  const answer = await callStorageFunction(
    "storage-create-upload-url",
    {
      fileName: file.name,
      mimeType: fileToUpload.type,
      fileSize: fileToUpload.size,
    },
    UPLOAD_TIMEOUT_MIN_MS,
  );
  const { data: target } = parseReply(uploadTargetSchema, answer, "storage-create-upload-url");

  await sendUpload(
    () =>
      createClient()
        .storage.from(STORAGE_BUCKETS.FILES)
        .uploadToSignedUrl(target.path, target.token, fileToUpload, {
          contentType: fileToUpload.type,
        }),
    uploadTimeoutMs(fileToUpload.size),
  ).catch((error: unknown) => {
    throw toAppError(error);
  });

  await confirmUpload(target.fileId);
  return { fileId: target.fileId, path: target.path };
}

export async function deleteFile(fileId: string): Promise<void> {
  await callStorageFunction("storage-delete-file", { fileId }, UPLOAD_TIMEOUT_MIN_MS);
}
