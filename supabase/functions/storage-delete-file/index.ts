import { envelopeError, envelopeOk, envelopeUnexpected } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { isUuid } from "../_shared/is-uuid.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "storage-delete-file";

const isFilled = (value: unknown): value is string => typeof value === "string" && value !== "";

const notFound = () => envelopeError("not_found", "File not found.", 404);

async function deleteFile(call: UserCall): Promise<Response> {
  const { fileId } = call.body;
  if (!isUuid(fileId)) return notFound();
  call.errorContext.file_id = fileId;

  const { data, error } = await call.supabase.rpc("soft_delete_user_file", { p_file_id: fileId });
  if (error?.code === "P0002") return notFound();
  if (error) return call.refuse(error, "soft_delete_user_file RPC failed");

  const { deleted, bucket, storage_path } = isRecord(data) ? data : {};
  if (deleted !== true || !isFilled(bucket) || !isFilled(storage_path)) {
    call.trackError("soft_delete_user_file returned unexpected payload", {
      ...call.errorContext,
      data,
    });
    return envelopeUnexpected();
  }

  const { error: storageError } = await call.admin.storage.from(bucket).remove([storage_path]);
  if (storageError) {
    call.trackError("storage cleanup failed post-soft_delete (orphan_storage)", {
      ...call.errorContext,
      bucket,
      storage_path,
      error: storageError.message,
      severity: "critical",
    });
  }

  return envelopeOk({ deleted: true as const });
}

export const handler = userEndpoint(SOURCE, deleteFile);

if (!Deno.env.get("STORAGE_DELETE_FILE_TEST")) {
  Deno.serve(handler);
}
