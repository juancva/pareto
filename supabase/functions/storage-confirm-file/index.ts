import { parsePublicId } from "../_shared/public-id.ts";
import { isNotAuthorized } from "../_shared/is-not-authorized.ts";
import { isRecord } from "../_shared/is-record.ts";
import { isUuid } from "../_shared/is-uuid.ts";
import { logFileEvent } from "../_shared/log-file-event.ts";
import { ALLOWED_ENTITY_TYPES } from "../_shared/storage-constants.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "storage-confirm-file";

function explainRefusal(call: UserCall, fileId: string, error: { code: string; message: string }) {
  if (error.code === "40001") {
    return call.fail(
      "already_confirmed_different",
      "This file has already been confirmed for a different entity.",
      409,
    );
  }
  if (error.code === "55000") {
    return call.fail("upload_incomplete", "The file did not finish uploading.", 409);
  }
  if (error.code === "P0002") return call.fail("not_found", "File not found.", 404);
  if (isNotAuthorized(error)) return call.fail("forbidden", "Not authorized.", 403);

  call.trackError("confirm_user_file RPC failed", {
    user_id: call.userId,
    fileId,
    error: error.message,
    code: error.code,
  });
  return call.failUnexpectedly();
}

async function confirmFile(call: UserCall): Promise<Response> {
  const { entityType, entityId } = call.body;
  const fileId = parsePublicId("file", call.body.fileId);

  if (!fileId) return call.fail("not_found", "File not found.", 404);
  if (typeof entityType !== "string" || !ALLOWED_ENTITY_TYPES.has(entityType)) {
    return call.fail("invalid_entity_type", "Invalid entity type.", 400);
  }
  if (!isUuid(entityId)) {
    return call.fail("invalid_entity_id", "Invalid entity ID format.", 400);
  }

  const { data, error } = await call.supabase.rpc("confirm_user_file", {
    p_file_id: fileId,
    p_entity_type: entityType,
    p_entity_id: entityId,
  });
  if (error) return explainRefusal(call, fileId, error);

  if (!isRecord(data) || data.confirmed !== true) {
    call.trackError("confirm_user_file returned unexpected payload", {
      user_id: call.userId,
      fileId,
      data,
    });
    return call.failUnexpectedly();
  }

  if (data.was_idempotent !== true) {
    logFileEvent(call, SOURCE, "file_confirmed", {
      file_id: fileId,
      entity_type: entityType,
      entity_id: entityId,
    });
  }
  return call.ok({ confirmed: true as const });
}

export const handler = userEndpoint(SOURCE, confirmFile);

if (!Deno.env.get("STORAGE_CONFIRM_FILE_TEST")) {
  Deno.serve(handler);
}
