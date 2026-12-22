import { corsHeaders } from "../_shared/cors.ts";
import { envelopeOk, envelopeError } from "../_shared/envelope.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError } from "../_shared/track-error.ts";
import { logger } from "../_shared/logger.ts";
import { checkRateLimit, rateLimitHeaders } from "../_shared/rate-limit.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { ALLOWED_ENTITY_TYPES } from "../_shared/storage-constants.ts";

const SOURCE = "storage-confirm-file";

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

  const cap = await readWithBodyCap(req, 32_000);
  if (!cap.ok) {
    return envelopeError("payload_too_large", "Request payload too large", 413, { origin });
  }

  let body: { fileId?: unknown; entityType?: unknown; entityId?: unknown };
  try {
    body = JSON.parse(cap.raw);
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400, { origin });
  }

  const { fileId, entityType, entityId } = body;

  // WHY: answer 404, not 400, so callers cannot probe which ids exist.
  if (typeof fileId !== "string" || !UUID_RE.test(fileId)) {
    return envelopeError("not_found", "File not found.", 404, { origin });
  }
  if (typeof entityType !== "string" || !ALLOWED_ENTITY_TYPES.has(entityType)) {
    return envelopeError("invalid_entity_type", "Invalid entity type.", 400, { origin });
  }
  if (typeof entityId !== "string" || !UUID_RE.test(entityId)) {
    return envelopeError("invalid_entity_id", "Invalid entity ID format.", 400, { origin });
  }

  try {
    const { data, error } = await supabase.rpc("confirm_user_file", {
      p_file_id: fileId,
      p_entity_type: entityType,
      p_entity_id: entityId,
    });

    if (error) {
      if (error.code === "40001") {
        return envelopeError(
          "already_confirmed_different",
          "This file has already been confirmed for a different entity.",
          409,
          { origin },
        );
      }
      if (error.code === "P0002") {
        return envelopeError("not_found", "File not found.", 404, { origin });
      }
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
}

if (!Deno.env.get("STORAGE_CONFIRM_FILE_TEST")) {
  Deno.serve(handler);
}
