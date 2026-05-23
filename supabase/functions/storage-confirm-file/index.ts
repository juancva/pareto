/**
 * storage-confirm-file
 *
 * Replaces the `confirmFileUpload` Server Action for cross-platform use.
 * Links a previously uploaded file to an entity. Idempotent: re-confirming
 * the same (entity_type, entity_id) returns success without re-logging audit.
 * Different entity returns conflict (40001).
 *
 * Rate limit: 20 uploads/min per user (key: "storage:{userId}").
 * Auth: Bearer JWT from Authorization header; validated via getUser().
 *
 * Input:  { fileId, entityType, entityId }
 * Output: { data: { confirmed: true }, error: null }
 *
 * ADR-0062, ADR-0089, ADR-0090.
 */

import { corsHeaders } from "../_shared/cors.ts";
import { envelopeOk, envelopeError } from "../_shared/envelope.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { logger } from "../_shared/logger.ts";
import { checkRateLimit, rateLimitHeaders } from "../_shared/rate-limit.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { ALLOWED_ENTITY_TYPES } from "../_shared/storage-constants.ts";

const SOURCE = "storage-confirm-file";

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

  // 2. Rate limit (per-operation key to prevent a single op from exhausting
  // the bucket for sibling ops like create/delete)
  const rateLimitKey = `storage:confirm:${user.id}`;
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

  // 3. Body size cap (before JSON parse; OOM defense per slice-3 S3-EC01).
  //    confirm-file accepts {fileId, entityType, entityId} — all UUIDs/short
  //    strings. 32 KB matches the storage-create-upload-url / -delete-file cap.
  const cap = await readWithBodyCap(req, 32_000);
  if (!cap.ok) {
    return envelopeError("payload_too_large", "Request payload too large", 413, { origin });
  }

  // 3b. Parse body
  let body: { fileId?: unknown; entityType?: unknown; entityId?: unknown };
  try {
    body = JSON.parse(cap.raw);
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400, { origin });
  }

  const { fileId, entityType, entityId } = body;

  // 4. Validate.
  // Note: invalid UUID format maps to 404 (not 400) on purpose. Same code as
  // P0002 below so callers cannot distinguish "garbage input" from "valid UUID
  // not owned by me", which defeats enumeration probes.
  if (typeof fileId !== "string" || !UUID_RE.test(fileId)) {
    return envelopeError("not_found", "File not found.", 404, { origin });
  }
  if (typeof entityType !== "string" || !ALLOWED_ENTITY_TYPES.has(entityType)) {
    return envelopeError("invalid_entity_type", "Invalid entity type.", 400, { origin });
  }
  if (typeof entityId !== "string" || !UUID_RE.test(entityId)) {
    return envelopeError("invalid_entity_id", "Invalid entity ID format.", 400, { origin });
  }

  // 5. Business logic
  try {
    const { data, error } = await supabase.rpc("confirm_user_file", {
      p_file_id: fileId,
      p_entity_type: entityType,
      p_entity_id: entityId,
    });

    if (error) {
      // Different entity already confirmed (RAISE EXCEPTION ERRCODE 40001)
      if (error.code === "40001") {
        return envelopeError(
          "already_confirmed_different",
          "This file has already been confirmed for a different entity.",
          409,
          { origin },
        );
      }
      // Not found / not owned (P0002)
      if (error.code === "P0002") {
        return envelopeError("not_found", "File not found.", 404, { origin });
      }
      // RLS violation
      if (error.code === "42501") {
        return envelopeError("forbidden", "Not authorized.", 403, { origin });
      }

      trackError("confirm_user_file RPC failed", {
        user_id: user.id,
        fileId,
        error: error.message,
        code: error.code,
      });
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    const result = data as { confirmed: boolean; was_idempotent: boolean } | null;
    if (!result?.confirmed) {
      trackError("confirm_user_file returned unexpected payload", {
        user_id: user.id,
        fileId,
        data,
      });
      return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
    }

    // Audit log for first-time confirms (not idempotent re-confirms).
    // Fire-and-forget: do not block the happy-path response on log RPC latency.
    if (!result.was_idempotent) {
      adminSupabase
        .rpc("log_event", {
          p_level: "info",
          p_source: SOURCE,
          p_message: "file_confirmed",
          p_context: {
            user_id: user.id,
            file_id: fileId,
            entity_type: entityType,
            entity_id: entityId,
          },
        })
        .then(({ error }) => {
          if (error) logger.warn(SOURCE, "audit log_event failed", { err: error.message });
        })
        .catch((err) => logger.warn(SOURCE, "audit log_event threw", { err: String(err) }));
    }

    return envelopeOk({ confirmed: true as const }, { origin });
  } catch (err) {
    trackError("Unexpected error in storage-confirm-file", {
      user_id: user.id,
      fileId,
      error: err instanceof Error ? err.message : String(err),
    });
    return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
  }
});
