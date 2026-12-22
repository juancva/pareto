import { isNotAuthorized } from "../_shared/is-not-authorized.ts";
import {
  ALLOWED_UPLOAD_BUCKETS,
  ALLOWED_ENTITY_TYPES,
  ALLOWED_MIME_TYPES,
  MIME_EXTENSIONS,
  FILE_UPLOAD_MAX_SIZE_BYTES,
} from "../_shared/storage-constants.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "storage-create-upload-url";
const BYTES_PER_MB = 1_048_576;

interface UploadRequest {
  bucket: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  entityType: string | undefined;
}

function sanitizeFileName(raw: string): string {
  const dotIndex = raw.lastIndexOf(".");
  const ext = dotIndex > 0 ? raw.slice(dotIndex + 1).toLowerCase() : "";
  const base = dotIndex > 0 ? raw.slice(0, dotIndex) : raw;

  const cleaned = base
    .replace(/[^\w\s.-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 100);

  const safeName = cleaned || "file";
  return ext ? `${safeName}.${ext}` : safeName;
}

const isOneOf = (allowed: ReadonlySet<string>, value: unknown): value is string =>
  typeof value === "string" && allowed.has(value);

function readUploadRequest({ body, fail }: UserCall): UploadRequest | Response {
  const { bucket, fileName, mimeType, fileSize, entityType } = body;

  if (!isOneOf(ALLOWED_UPLOAD_BUCKETS, bucket)) {
    return fail("invalid_bucket", "Invalid storage bucket.", 400);
  }
  if (entityType !== undefined && !isOneOf(ALLOWED_ENTITY_TYPES, entityType)) {
    return fail("invalid_entity_type", "Invalid entity type.", 400);
  }
  if (!isOneOf(ALLOWED_MIME_TYPES, mimeType)) {
    return fail("invalid_mime", "This file type is not allowed.", 400);
  }
  if (typeof fileSize !== "number" || fileSize <= 0 || fileSize > FILE_UPLOAD_MAX_SIZE_BYTES) {
    const maxMb = Math.round(FILE_UPLOAD_MAX_SIZE_BYTES / BYTES_PER_MB);
    return fail("invalid_size", `File size must be between 1 byte and ${maxMb} MB.`, 400);
  }
  if (typeof fileName !== "string" || !fileName) {
    return fail("invalid_file_name", "fileName is required.", 400);
  }
  return { bucket, fileName, mimeType, fileSize, entityType };
}

async function createRow(
  { admin, userId, trackError, fail, failUnexpectedly }: UserCall,
  { bucket, fileName, mimeType, fileSize, entityType }: UploadRequest,
  storagePath: string,
): Promise<string | Response> {
  const { data, error } = await admin.rpc("create_user_file", {
    p_user_id: userId,
    p_bucket: bucket,
    p_storage_path: storagePath,
    p_file_name: sanitizeFileName(fileName),
    p_file_size: fileSize,
    p_mime_type: mimeType,
    p_entity_type: entityType,
  });
  if (error) {
    if (isNotAuthorized(error)) return fail("forbidden", "Not authorized.", 403);
    trackError("create_user_file RPC failed", {
      user_id: userId,
      error: error.message,
      code: error.code,
    });
    return failUnexpectedly();
  }

  const fileId = (data as { file_id?: string } | null)?.file_id;
  if (fileId) return fileId;
  trackError("create_user_file did not return file_id", { user_id: userId });
  return failUnexpectedly();
}

async function createUploadUrl(call: UserCall): Promise<Response> {
  const upload = readUploadRequest(call);
  if (upload instanceof Response) return upload;

  const { bucket, mimeType, entityType = "general" } = upload;
  const storagePath = `${call.userId}/${entityType}/${crypto.randomUUID()}.${MIME_EXTENSIONS[mimeType]}`;
  const fileId = await createRow(call, upload, storagePath);
  if (fileId instanceof Response) return fileId;

  const { data, error } = await call.admin.storage
    .from(bucket)
    .createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data) {
    call.trackError("createSignedUploadUrl failed (orphan user_files row left for janitor)", {
      user_id: call.userId,
      bucket,
      storagePath,
      fileId,
      error: error?.message ?? "No signed URL returned",
    });
    return call.fail("signed_url_failed", "Could not prepare the upload. Please try again.", 500);
  }
  return call.ok({ token: data.token, path: storagePath, fileId });
}

export const handler = userEndpoint(SOURCE, createUploadUrl);

if (!Deno.env.get("STORAGE_CREATE_UPLOAD_URL_TEST")) {
  Deno.serve(handler);
}
