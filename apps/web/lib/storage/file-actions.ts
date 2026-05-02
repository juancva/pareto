"use server";

import { logError, logAudit } from "@/lib/logging";
import { withAction } from "@/lib/actions/with-action";
import { actionFail, type ActionResult } from "@/lib/actions/types";
import {
  FILE_UPLOAD_MIME_TYPES,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  ALLOWED_UPLOAD_BUCKETS,
  ALLOWED_ENTITY_TYPES,
  MIME_EXTENSIONS,
} from "@/lib/storage/constants";

interface UploadUrlResult {
  token: string;
  path: string;
  fileId: string;
}

const ALLOWED_MIME_SET = new Set<string>(FILE_UPLOAD_MIME_TYPES);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function extensionFromMime(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType] ?? "bin";
}

/**
 * Validates the upload, generates a signed upload URL, and creates an
 * unconfirmed user_files row via create_user_file RPC.
 */
export async function createUploadUrl(
  bucket: string,
  fileName: string,
  mimeType: string,
  fileSize: number,
  entityType?: string,
): Promise<ActionResult<UploadUrlResult>> {
  if (!ALLOWED_UPLOAD_BUCKETS.has(bucket)) {
    return actionFail("invalid_bucket", "Invalid storage bucket.");
  }
  if (entityType && !ALLOWED_ENTITY_TYPES.has(entityType)) {
    return actionFail("invalid_entity_type", "Invalid entity type.");
  }
  if (!ALLOWED_MIME_SET.has(mimeType)) {
    return actionFail("invalid_mime", "This file type is not allowed.");
  }
  if (fileSize <= 0 || fileSize > FILE_UPLOAD_MAX_SIZE_BYTES) {
    const maxMB = Math.round(FILE_UPLOAD_MAX_SIZE_BYTES / 1_048_576);
    return actionFail("invalid_size", `File size must be between 1 byte and ${maxMB} MB.`);
  }

  return withAction("storage.create_upload_url", { guard: "auth" }, async ({ user, supabase }) => {
    const safeName = sanitizeFileName(fileName);
    const ext = extensionFromMime(mimeType);
    const folder = entityType || "general";
    const storagePath = `${user.id}/${folder}/${crypto.randomUUID()}.${ext}`;

    const { data: signedData, error: signedError } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(storagePath, { upsert: false });

    if (signedError || !signedData) {
      void logError("storage.create_upload_url", signedError?.message ?? "No signed URL returned", {
        bucket,
        storagePath,
      });
      return actionFail("signed_url_failed", "Could not prepare the upload. Please try again.");
    }

    const { data: rpcData, error: rpcError } = await supabase.rpc("create_user_file", {
      p_bucket: bucket,
      p_storage_path: storagePath,
      p_file_name: safeName,
      p_file_size: fileSize,
      p_mime_type: mimeType,
      p_entity_type: entityType ?? undefined,
    });

    if (rpcError || !rpcData) {
      throw rpcError ?? new Error("create_user_file returned no data");
    }

    const fileId = (rpcData as { file_id?: string }).file_id;
    if (!fileId) {
      throw new Error("create_user_file did not return file_id");
    }

    return {
      token: signedData.token,
      path: storagePath,
      fileId,
    } satisfies UploadUrlResult;
  });
}

/**
 * Confirms a previously uploaded file by linking it to an entity. Idempotent:
 * re-confirming the same (entity_type, entity_id) returns success without
 * re-logging audit. Different entity returns conflict.
 */
export async function confirmFileUpload(
  fileId: string,
  entityType: string,
  entityId: string,
): Promise<ActionResult<{ confirmed: true }>> {
  if (!ALLOWED_ENTITY_TYPES.has(entityType)) {
    return actionFail("invalid_entity_type", "Invalid entity type.");
  }
  if (!UUID_RE.test(entityId)) {
    return actionFail("invalid_entity_id", "Invalid entity ID format.");
  }
  if (!UUID_RE.test(fileId)) {
    return actionFail("not_found", "File not found.");
  }

  return withAction("storage.confirm_file", { guard: "auth" }, async ({ user, supabase }) => {
    const { data, error } = await supabase.rpc("confirm_user_file", {
      p_file_id: fileId,
      p_entity_type: entityType,
      p_entity_id: entityId,
    });

    if (error) {
      // Different entity already confirmed (RAISE EXCEPTION ERRCODE 40001)
      if (error.code === "40001") {
        return actionFail(
          "already_confirmed_different",
          "This file has already been confirmed for a different entity.",
        );
      }
      // Not found / not owned (P0002)
      if (error.code === "P0002") {
        return actionFail("not_found", "File not found.");
      }
      // 42501 -> forbidden, anything else -> unexpected (handled by withAction)
      throw error;
    }

    const result = data as { confirmed: boolean; was_idempotent: boolean } | null;
    if (!result?.confirmed) {
      throw new Error("confirm_user_file returned unexpected payload");
    }

    // Idempotent re-confirm: do NOT duplicate audit log
    if (!result.was_idempotent) {
      void logAudit({
        userId: user.id,
        action: "file_confirmed",
        entityType: "user_files",
        entityId: fileId,
      });
    }

    return { confirmed: true as const };
  });
}

/**
 * Soft-deletes a file: marks the DB row deleted_at FIRST, then removes the
 * Storage object. If Storage cleanup fails post-soft_delete, the file is
 * already invisible to the user (deleted_at) and a janitor cron can retry.
 *
 * Order rationale (C2 fix): orphan-storage is recoverable via janitor;
 * orphan-row visible to the user is not. Always make the DB the source of truth.
 */
export async function deleteFile(fileId: string): Promise<ActionResult<{ deleted: true }>> {
  if (!UUID_RE.test(fileId)) {
    return actionFail("not_found", "File not found.");
  }

  return withAction("storage.delete_file", { guard: "auth" }, async ({ user, supabase }) => {
    const { data, error } = await supabase.rpc("soft_delete_user_file", {
      p_file_id: fileId,
    });

    if (error) {
      if (error.code === "P0002") {
        return actionFail("not_found", "File not found.");
      }
      throw error;
    }

    const payload = data as { deleted: boolean; bucket: string; storage_path: string } | null;
    if (!payload?.deleted || !payload.bucket || !payload.storage_path) {
      throw new Error("soft_delete_user_file returned unexpected payload");
    }

    // Storage cleanup AFTER DB soft delete. If this fails, the user already
    // sees the file as removed; a janitor cron can retry.
    const { error: storageError } = await supabase.storage
      .from(payload.bucket)
      .remove([payload.storage_path]);

    if (storageError) {
      void logError("storage.delete_file.orphan_storage", storageError.message, {
        fileId,
        bucket: payload.bucket,
        storagePath: payload.storage_path,
        severity: "critical",
      });
      // Intentional: return success to the client. The row is marked deleted,
      // janitor will retry storage cleanup.
    }

    void logAudit({
      userId: user.id,
      action: "file_deleted",
      entityType: "user_files",
      entityId: fileId,
    });

    return { deleted: true as const };
  });
}
