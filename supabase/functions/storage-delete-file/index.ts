/**
 * storage-delete-file
 *
 * Replaces the `deleteFile` Server Action for cross-platform use.
 * Soft-deletes a file: marks the DB row deleted_at FIRST, then removes the
 * Storage object. If Storage cleanup fails post-soft_delete, the file is
 * already invisible to the user (deleted_at) and a janitor cron can retry.
 *
 * Order rationale: orphan-storage is recoverable via janitor;
 * orphan-row visible to the user is not. Always make the DB the source of truth.
 *
 * Rate limit: 20 uploads/min per user (key: "storage:{userId}").
 * Auth: Bearer JWT from Authorization header; validated via getUser().
 *
 * Input:  { fileId }
 * Output: { data: { deleted: true }, error: null }
 *
 * ADR-0062, ADR-0089, ADR-0090.
 */

import { corsHeaders } from "../_shared/cors.ts";
import { envelopeOk, envelopeError } from "../_shared/envelope.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { logger } from "../_shared/logger.ts";
import { checkRateLimit, rateLimitHeaders } from "../_shared/rate-limit.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";

const SOURCE = "storage-delete-file";

const RATE_LIMIT_CONFIG = { maxRequests: 20, windowSeconds: 60 };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  // 2. Rate limit (per-operation key so a create flood cannot starve deletes)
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

  // 3. Body size cap (before JSON parse; OOM defense per slice-3 S3-EC01).
  //    delete-file accepts only {fileId} as a UUID. 32 KB matches the storage
  //    -create-upload-url / -confirm-file cap; 8 KB would also work but the
  //    common cap simplifies the per-EF reasoning.
  const cap = await readWithBodyCap(req, 32_000);
  if (!cap.ok) {
    return envelopeError("payload_too_large", "Request payload too large", 413, { origin });
  }

  // 3b. Parse body
  let body: { fileId?: unknown };
  try {
    body = JSON.parse(cap.raw);
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400, { origin });
  }

  const { fileId } = body;

  // 4. Validate.
  // Note: invalid UUID format maps to 404 (not 400) on purpose. Same code as
  // P0002 below so callers cannot distinguish "garbage input" from "valid UUID
  // not owned by me", which defeats enumeration probes.
  if (typeof fileId !== "string" || !UUID_RE.test(fileId)) {
    return envelopeError("not_found", "File not found.", 404, { origin });
  }

  // 5. Business logic: soft delete in DB FIRST (C2 fix order)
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

    // Storage cleanup AFTER DB soft delete (C2 fix order).
    // If this fails, the user already sees the file as removed; a janitor cron
    // can retry. Return success to the client regardless.
    const { error: storageError } = await supabase.storage
      .from(payload.bucket)
      .remove([payload.storage_path]);

    if (storageError) {
      // Best-effort: log critical but do not fail the response
      trackError("storage cleanup failed post-soft_delete (orphan_storage)", {
        user_id: user.id,
        fileId,
        bucket: payload.bucket,
        storagePath: payload.storage_path,
        error: storageError.message,
        severity: "critical",
      });
    }

    // Audit log. Fire-and-forget: do not block the happy-path response on log
    // RPC latency. Failures still surface via logger.warn for observability.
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
});
