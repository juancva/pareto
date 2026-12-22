import { corsHeaders } from "../_shared/cors.ts";
import { envelopeOk, envelopeError } from "../_shared/envelope.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError } from "../_shared/track-error.ts";
import { logger } from "../_shared/logger.ts";
import { checkRateLimit, rateLimitHeaders } from "../_shared/rate-limit.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";

const SOURCE = "storage-delete-file";

const RATE_LIMIT_CONFIG = { maxRequests: 20, windowSeconds: 60 };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// WHY: never call setSession here; concurrent requests in the isolate share this client.
const adminSupabase = createServiceClient();
const trackError = makeTrackError(SOURCE, adminSupabase);

export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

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

  const rateLimitKey = `storage:delete:${user.id}`;
  const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMIT_CONFIG);
  const rlHeaders = { ...corsHeaders(origin), ...rateLimitHeaders(rateLimitResult) };

  if (!rateLimitResult.allowed) {
    const retryAfter = Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000);
    return new Response(
      JSON.stringify({
        data: null,
        error: { code: "rate_limit_exceeded", message: "Too many requests. Please slow down." },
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

  const cap = await readWithBodyCap(req, 32_000);
  if (!cap.ok) {
    return envelopeError("payload_too_large", "Request payload too large", 413, { origin });
  }

  let body: { fileId?: unknown };
  try {
    body = JSON.parse(cap.raw);
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400, { origin });
  }

  const { fileId } = body;

  // WHY: answer 404, not 400, so callers cannot probe which ids exist.
  if (typeof fileId !== "string" || !UUID_RE.test(fileId)) {
    return envelopeError("not_found", "File not found.", 404, { origin });
  }

  // WHY: soft-delete the row first, so a storage failure never leaves a visible broken file.
  try {
    const { data, error } = await supabase.rpc("soft_delete_user_file", {
      p_file_id: fileId,
    });

    if (error) {
      if (error.code === "P0002") {
        return envelopeError("not_found", "File not found.", 404, { origin });
      }
      if (error.code === "42501") {
        return envelopeError("forbidden", "Not authorized.", 403, { origin });
      }

      trackError("soft_delete_user_file RPC failed", {
        user_id: user.id,
        fileId,
        error: error.message,
        code: error.code,
      });
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    const payload = data as { deleted: boolean; bucket: string; storage_path: string } | null;
    if (!payload?.deleted || !payload.bucket || !payload.storage_path) {
      trackError("soft_delete_user_file returned unexpected payload", {
        user_id: user.id,
        fileId,
        data,
      });
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    const { error: storageError } = await supabase.storage
      .from(payload.bucket)
      .remove([payload.storage_path]);

    if (storageError) {
      trackError("storage cleanup failed post-soft_delete (orphan_storage)", {
        user_id: user.id,
        fileId,
        bucket: payload.bucket,
        storagePath: payload.storage_path,
        error: storageError.message,
        severity: "critical",
      });
    }

    adminSupabase
      .rpc("log_event", {
        p_level: "info",
        p_source: SOURCE,
        p_message: "file_deleted",
        p_context: {
          user_id: user.id,
          file_id: fileId,
          bucket: payload.bucket,
          storage_path: payload.storage_path,
        },
      })
      .then(({ error }) => {
        if (error) logger.warn(SOURCE, "audit log_event failed", { err: error.message });
      })
      .catch((err) => logger.warn(SOURCE, "audit log_event threw", { err: String(err) }));

    return envelopeOk({ deleted: true as const }, { origin });
  } catch (err) {
    trackError("Unexpected error in storage-delete-file", {
      user_id: user.id,
      fileId,
      error: err instanceof Error ? err.message : String(err),
    });
    return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
  }
}

if (!Deno.env.get("STORAGE_DELETE_FILE_TEST")) {
  Deno.serve(handler);
}
