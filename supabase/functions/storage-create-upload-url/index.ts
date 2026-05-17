/**
 * storage-create-upload-url
 *
 * Replaces the `createUploadUrl` Server Action for cross-platform use.
 * Validates inputs, generates a signed upload URL, and creates an unconfirmed
 * user_files row via create_user_file RPC.
 *
 * Rate limit: 20 uploads/min per user (key: "storage:{userId}").
 * Auth: Bearer JWT from Authorization header; validated via getUser().
 *
 * Input:  { bucket, fileName, mimeType, fileSize, entityType? }
 * Output: { data: { token, path, fileId }, error: null }
 *
 * Cross-platform: callable from web (supabase.functions.invoke) and mobile
 * (@pareto/db supabase.functions.invoke). Both auto-attach the session token.
 * ADR-0062, ADR-0089, ADR-0090.
 */

import { corsHeaders } from "../_shared/cors.ts";
import { envelopeOk, envelopeError } from "../_shared/envelope.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { logger } from "../_shared/logger.ts";
import { checkRateLimit, rateLimitHeaders } from "../_shared/rate-limit.ts";

const SOURCE = "storage-create-upload-url";

const RATE_LIMIT_CONFIG = { maxRequests: 20, windowSeconds: 60 };

const ALLOWED_UPLOAD_BUCKETS = new Set(["files", "temp"]);
const ALLOWED_ENTITY_TYPES = new Set([
  "general",
  "documents",
  "invoices",
  "receipts",
  "avatars",
  "attachments",
]);
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
const FILE_UPLOAD_MAX_SIZE_BYTES = 52_428_800; // 50 MB

// service-only: do not setSession on this client. Shared across concurrent
// requests in the same Deno isolate; only used for log_event RPC writes
// to system_logs (no auth state attached).
const adminSupabase = createServiceClient();

async function trackError(message: string, context: Record<string, unknown>) {
  logger.error(SOURCE, message, context);
  try {
    await adminSupabase.rpc("log_event", {
      p_level: "error",
      p_source: SOURCE,
      p_message: message,
      p_context: context,
    });
  } catch (err) {
    logger.error(SOURCE, "log_event RPC failed", { err: String(err) });
  }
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

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // 1. Auth
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return envelopeError("unauthorized", "Missing or invalid Authorization header", 401, {
      origin,
    });
  }

  const supabase = createAuthClient(authHeader);
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return envelopeError("unauthorized", "Unauthorized", 401, { origin });
  }

  // 2. Rate limit (per-operation key to prevent a single op from exhausting
  // the bucket for sibling ops like delete/confirm)
  const rateLimitKey = `storage:create:${user.id}`;
  const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMIT_CONFIG);
  const rlHeaders = { ...corsHeaders(origin), ...rateLimitHeaders(rateLimitResult) };

  if (!rateLimitResult.allowed) {
    const retryAfter = Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000);
    return new Response(
      JSON.stringify({
        data: null,
        error: { code: "rate_limit_exceeded", message: "Too many uploads. Please slow down." },
      }),
      {
        status: 429,
        headers: {
          ...rlHeaders,
          "Content-Type": "application/json",
          "Retry-After": String(retryAfter),
        },
      },
    );
  }

  // 3. Parse body
  let body: { bucket?: unknown; fileName?: unknown; mimeType?: unknown; fileSize?: unknown; entityType?: unknown };
  try {
    body = await req.json();
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400, { origin });
  }

  const { bucket, fileName, mimeType, fileSize, entityType } = body;

  // 4. Validate
  if (typeof bucket !== "string" || !ALLOWED_UPLOAD_BUCKETS.has(bucket)) {
    return envelopeError("invalid_bucket", "Invalid storage bucket.", 400, { origin });
  }
  if (entityType !== undefined && (typeof entityType !== "string" || !ALLOWED_ENTITY_TYPES.has(entityType))) {
    return envelopeError("invalid_entity_type", "Invalid entity type.", 400, { origin });
  }
  if (typeof mimeType !== "string" || !ALLOWED_MIME_TYPES.has(mimeType)) {
    return envelopeError("invalid_mime", "This file type is not allowed.", 400, { origin });
  }
  if (
    typeof fileSize !== "number" ||
    fileSize <= 0 ||
    fileSize > FILE_UPLOAD_MAX_SIZE_BYTES
  ) {
    const maxMB = Math.round(FILE_UPLOAD_MAX_SIZE_BYTES / 1_048_576);
    return envelopeError(
      "invalid_size",
      `File size must be between 1 byte and ${maxMB} MB.`,
      400,
      { origin },
    );
  }
  if (typeof fileName !== "string" || !fileName) {
    return envelopeError("invalid_file_name", "fileName is required.", 400, { origin });
  }

  // 5. Business logic.
  // Order: create_user_file RPC FIRST (DB row + ownership check via SECURITY
  // DEFINER), then mint the signed upload URL. If the RPC fails, no orphan
  // signed URL exists. If signed URL minting fails after the RPC succeeds, the
  // orphan row is is_confirmed=false + queryable (janitor cleanup pattern).
  try {
    const safeName = sanitizeFileName(fileName);
    const ext = MIME_EXTENSIONS[mimeType] ?? "bin";
    const folder = typeof entityType === "string" ? entityType : "general";
    const storagePath = `${user.id}/${folder}/${crypto.randomUUID()}.${ext}`;

    const { data: rpcData, error: rpcError } = await supabase.rpc("create_user_file", {
      p_bucket: bucket,
      p_storage_path: storagePath,
      p_file_name: safeName,
      p_file_size: fileSize,
      p_mime_type: mimeType,
      p_entity_type: typeof entityType === "string" ? entityType : undefined,
    });

    if (rpcError) {
      await trackError("create_user_file RPC failed", {
        user_id: user.id,
        error: rpcError.message,
        code: rpcError.code,
      });
      // Map specific Postgres error codes
      if (rpcError.code === "42501") {
        return envelopeError("forbidden", "Not authorized.", 403, { origin });
      }
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    if (!rpcData) {
      await trackError("create_user_file returned no data", { user_id: user.id });
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    const fileId = (rpcData as { file_id?: string }).file_id;
    if (!fileId) {
      await trackError("create_user_file did not return file_id", { user_id: user.id });
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    const { data: signedData, error: signedError } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(storagePath, { upsert: false });

    if (signedError || !signedData) {
      await trackError("createSignedUploadUrl failed (orphan user_files row left for janitor)", {
        user_id: user.id,
        bucket,
        storagePath,
        fileId,
        error: signedError?.message ?? "No signed URL returned",
      });
      return envelopeError(
        "signed_url_failed",
        "Could not prepare the upload. Please try again.",
        500,
        { origin },
      );
    }

    return envelopeOk(
      { token: signedData.token, path: storagePath, fileId },
      { origin },
    );
  } catch (err) {
    await trackError("Unexpected error in storage-create-upload-url", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
  }
});
