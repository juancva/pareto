import { isNotAuthorized } from "../_shared/is-not-authorized.ts";
import { isRecord } from "../_shared/is-record.ts";
import { throwIfOverCallLimit } from "../_shared/over-call-limit.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "storage-delete-file";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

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
  const { fileId } = call.body;
  if (!isUuid(fileId)) return call.fail("not_found", "File not found.", 404);

  const { data, error } = await call.supabase.rpc("soft_delete_user_file", { p_file_id: fileId });
  if (error) {
    throwIfOverCallLimit(error);
    return explainRefusal(call, fileId, error);
  }

  const { deleted, bucket, storage_path } = isRecord(data) ? data : {};
  if (deleted !== true || !isFilled(bucket) || !isFilled(storage_path)) {
    call.trackError("soft_delete_user_file returned unexpected payload", {
      user_id: call.userId,
      fileId,
      data,
    });
    return call.failUnexpectedly();
  }

  const { error: storageError } = await call.admin.storage.from(bucket).remove([storage_path]);
  if (storageError) {
    call.trackError("storage cleanup failed post-soft_delete (orphan_storage)", {
      user_id: call.userId,
      file_id: fileId,
      bucket,
      storage_path,
      error: storageError.message,
      severity: "critical",
    });
  }

  return call.ok({ deleted: true as const });
}

export const handler = userEndpoint(SOURCE, deleteFile);

if (!Deno.env.get("STORAGE_DELETE_FILE_TEST")) {
  Deno.serve(handler);
}
