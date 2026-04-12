"use server";

import { createClient } from "@/lib/supabase/server";
import { logError, logAudit } from "@/lib/logging";
import {
  FILE_UPLOAD_MIME_TYPES,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  ALLOWED_UPLOAD_BUCKETS,
  ALLOWED_ENTITY_TYPES,
  MIME_EXTENSIONS,
} from "@/lib/storage/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ActionSuccess<T> {
  data: T;
  error: null;
}

interface ActionError {
  data: null;
  error: { code: string; message: string };
}

type ActionResult<T> = ActionSuccess<T> | ActionError;

interface UploadUrlResult {
  token: string;
  path: string;
  fileId: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ALLOWED_MIME_SET = new Set<string>(FILE_UPLOAD_MIME_TYPES);

function fail(code: string, message: string): ActionError {
  return { data: null, error: { code, message } };
}

/**
 * Sanitizes a filename for DB display (file_name column). Not used in storage
 * path generation (paths use crypto.randomUUID + MIME-derived extension).
 */
function sanitizeFileName(raw: string): string {
  const dotIndex = raw.lastIndexOf(".");
  const ext = dotIndex > 0 ? raw.slice(dotIndex + 1).toLowerCase() : "";
  const base = dotIndex > 0 ? raw.slice(0, dotIndex) : raw;

  const cleaned = base
    .replace(/[^\w\s.-]/g, "") // strip non-word chars except space, dot, hyphen
    .replace(/[\s_]+/g, "-") // spaces/underscores to hyphens
    .replace(/-{2,}/g, "-") // collapse consecutive hyphens
    .replace(/^-|-$/g, "") // trim leading/trailing hyphens
    .toLowerCase()
    .slice(0, 100);

  const safeName = cleaned || "file";
  return ext ? `${safeName}.${ext}` : safeName;
}

function extensionFromMime(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType] ?? "bin";
}

// ---------------------------------------------------------------------------
// Server Actions
// ---------------------------------------------------------------------------

/**
 * Validates the upload, generates a signed upload URL, and creates an
 * unconfirmed user_files row. Returns the upload token and storage path.
 */
export async function createUploadUrl(
  bucket: string,
  fileName: string,
  mimeType: string,
  fileSize: number,
  entityType?: string,
): Promise<ActionResult<UploadUrlResult>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("auth_required", "You must be signed in to upload files.");

    if (!ALLOWED_UPLOAD_BUCKETS.has(bucket)) {
      return fail("invalid_bucket", "Invalid storage bucket.");
    }

    if (entityType && !ALLOWED_ENTITY_TYPES.has(entityType)) {
      return fail("invalid_entity_type", "Invalid entity type.");
    }

    if (!ALLOWED_MIME_SET.has(mimeType)) {
      return fail("invalid_mime", "This file type is not allowed.");
    }

    if (fileSize <= 0 || fileSize > FILE_UPLOAD_MAX_SIZE_BYTES) {
      const maxMB = Math.round(FILE_UPLOAD_MAX_SIZE_BYTES / 1_048_576);
      return fail("invalid_size", `File size must be between 1 byte and ${maxMB} MB.`);
    }

    const safeName = sanitizeFileName(fileName);
    const ext = extensionFromMime(mimeType);
    const folder = entityType || "general";
    const storagePath = `${user.id}/${folder}/${crypto.randomUUID()}.${ext}`;

    const { data: signedData, error: signedError } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(storagePath, { upsert: false });

    if (signedError || !signedData) {
      logError("storage.create_upload_url", signedError?.message ?? "No signed URL returned", {
        bucket,
        storagePath,
      });
      return fail("signed_url_failed", "Could not prepare the upload. Please try again.");
    }

    // Create unconfirmed tracking row
    const { data: fileRow, error: insertError } = await supabase
      .from("user_files")
      .insert({
        user_id: user.id,
        bucket,
        storage_path: storagePath,
        file_name: safeName,
        file_size: fileSize,
        mime_type: mimeType,
        entity_type: entityType ?? null,
        is_confirmed: false,
        created_by: user.id,
        updated_by: user.id,
      })
      .select("id")
      .single();

    if (insertError || !fileRow) {
      logError("storage.create_file_row", insertError?.message ?? "Insert returned no data", {
        bucket,
        storagePath,
      });
      return fail("tracking_failed", "Could not register the file. Please try again.");
    }

    return {
      data: { token: signedData.token, path: storagePath, fileId: fileRow.id },
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("storage.create_upload_url.unexpected", message);
    return fail("unexpected", "An unexpected error occurred. Please try again.");
  }
}

/**
 * Confirms a previously uploaded file by linking it to an entity. Sets
 * is_confirmed=true and records entity_type + entity_id.
 */
export async function confirmFileUpload(
  fileId: string,
  entityType: string,
  entityId: string,
): Promise<ActionResult<{ confirmed: true }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("auth_required", "You must be signed in.");

    const { data: existing, error: fetchError } = await supabase
      .from("user_files")
      .select("id, user_id, is_confirmed")
      .eq("id", fileId)
      .single();

    if (fetchError || !existing) {
      return fail("not_found", "File not found.");
    }
    if (existing.user_id !== user.id) {
      return fail("forbidden", "You do not own this file.");
    }
    if (existing.is_confirmed) {
      return fail("already_confirmed", "This file has already been confirmed.");
    }

    if (!ALLOWED_ENTITY_TYPES.has(entityType)) {
      return fail("invalid_entity_type", "Invalid entity type.");
    }

    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(entityId)) {
      return fail("invalid_entity_id", "Invalid entity ID format.");
    }

    const { data: updated, error: updateError } = await supabase
      .from("user_files")
      .update({
        is_confirmed: true,
        entity_type: entityType,
        entity_id: entityId,
        confirmed_at: new Date().toISOString(),
        updated_by: user.id,
      })
      .eq("id", fileId)
      .select("id")
      .single();

    if (updateError || !updated) {
      logError("storage.confirm_file", updateError?.message ?? "RLS blocked or row not found", {
        fileId,
      });
      return fail("update_failed", "Could not confirm the file. Please try again.");
    }

    void logAudit({
      userId: user.id,
      action: "file_confirmed",
      entityType: "user_files",
      entityId: fileId,
    });

    return { data: { confirmed: true }, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("storage.confirm_file.unexpected", message);
    return fail("unexpected", "An unexpected error occurred. Please try again.");
  }
}

/**
 * Deletes a file from storage and removes the tracking row. Deletes from
 * Storage API first, then the DB row (prevents orphaned files).
 */
export async function deleteFile(
  fileId: string,
): Promise<ActionResult<{ deleted: true; rowCleanupPending?: boolean }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("auth_required", "You must be signed in.");

    const { data: file, error: fetchError } = await supabase
      .from("user_files")
      .select("id, user_id, bucket, storage_path")
      .eq("id", fileId)
      .single();

    if (fetchError || !file) {
      return fail("not_found", "File not found.");
    }
    if (file.user_id !== user.id) {
      return fail("forbidden", "You do not own this file.");
    }

    // Storage API first, then DB row (prevents orphaned files if DB delete fails)
    const { error: storageError } = await supabase.storage
      .from(file.bucket)
      .remove([file.storage_path]);

    if (storageError) {
      logError("storage.delete_storage_object", storageError.message, {
        fileId,
        bucket: file.bucket,
        storagePath: file.storage_path,
      });
      return fail("storage_delete_failed", "Could not delete the file from storage.");
    }

    const { data: softDeleted, error: dbError } = await supabase
      .from("user_files")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: user.id,
      })
      .eq("id", fileId)
      .select("id")
      .single();

    if (dbError || !softDeleted) {
      logError("storage.delete_file_row", dbError?.message ?? "RLS blocked or row not found", {
        fileId,
      });
      return {
        data: { deleted: true, rowCleanupPending: true },
        error: null,
      };
    }

    void logAudit({
      userId: user.id,
      action: "file_deleted",
      entityType: "user_files",
      entityId: fileId,
    });

    return { data: { deleted: true }, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("storage.delete_file.unexpected", message);
    return fail("unexpected", "An unexpected error occurred. Please try again.");
  }
}
