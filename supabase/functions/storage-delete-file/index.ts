import { isNotAuthorized } from "../_shared/is-not-authorized.ts";
import { isRecord } from "../_shared/is-record.ts";
import { parsePublicId } from "../_shared/public-id.ts";
import { logFileEvent } from "../_shared/log-file-event.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "storage-delete-file";

const isFilled = (value: unknown): value is string => typeof value === "string" && value !== "";

function explainRefusal(call: UserCall, fileId: string, error: { code: string; message: string }) {
  if (error.code === "P0002") return call.fail("not_found", "File not found.", 404);
  if (isNotAuthorized(error)) return call.fail("forbidden", "Not authorized.", 403);

  call.trackError("soft_delete_user_file RPC failed", {
    user_id: call.userId,
    fileId,
    error: error.message,
    code: error.code,
  });
  return call.failUnexpectedly();
}

async function deleteFile(call: UserCall): Promise<Response> {
  const fileId = parsePublicId("file", call.body.fileId);
  if (!fileId) return call.fail("not_found", "File not found.", 404);

  const { data, error } = await call.supabase.rpc("soft_delete_user_file", { p_file_id: fileId });
  if (error) return explainRefusal(call, fileId, error);

  const { deleted, bucket, storage_path } = isRecord(data) ? data : {};
  if (deleted !== true || !isFilled(bucket) || !isFilled(storage_path)) {
    call.trackError("soft_delete_user_file returned unexpected payload", {
      user_id: call.userId,
      fileId,
      data,
    });
    return call.failUnexpectedly();
  }

  const object = { file_id: fileId, bucket, storage_path };
  const { error: storageError } = await call.admin.storage.from(bucket).remove([storage_path]);
  if (storageError) {
    call.trackError("storage cleanup failed post-soft_delete (orphan_storage)", {
      user_id: call.userId,
      ...object,
      error: storageError.message,
      severity: "critical",
    });
  }

  logFileEvent(call, SOURCE, "file_deleted", object);
  return call.ok({ deleted: true as const });
}

export const handler = userEndpoint(SOURCE, deleteFile);

if (!Deno.env.get("STORAGE_DELETE_FILE_TEST")) {
  Deno.serve(handler);
}
