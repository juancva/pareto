/**
 * Edge Function: POST /send-push
 *
 * Server-to-server only. Inserts notification rows then batches to Expo Push API.
 *
 * Auth: requires Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>.
 * User JWTs are explicitly rejected.
 *
 * Security hardening (P1-3):
 *   - Body size cap: 256 KB before JSON parse (1000 user_ids × ~250 bytes headroom)
 *   - No external rate limit added: service-role bearer required = only trusted callers.
 *     Abuse bounded by MAX_USER_IDS=1000 + service-key requirement.
 *   - Zod refactor intentionally skipped: existing manual UUID validation is correct
 *     and sufficient for this internal endpoint (not the Pareto win here).
 *
 * Flow:
 *   1. Validate service-role bearer token (constant-time compare)
 *   2. Body size cap (256 KB) + JSON parse
 *   3. Validate and parse request body (dedup + cap user_ids)
 *   4. bulk_insert_notifications RPC (returns user_id:notification_id mapping)
 *   5. get_push_tokens_for_users RPC
 *   6. Batch POST to Expo Push API (chunks of 100, parallel per chunk)
 *   7. delete_stale_push_tokens RPC (scoped by user_id+token pairs)
 *   8. Audit log (best-effort)
 *   9. Return { data: { notification_ids, recipient_count, sent_count }, error: null }
 */

import { createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_CHUNK_SIZE = 100;
const EXPO_FETCH_TIMEOUT_MS = 10_000;
const MAX_USER_IDS = 1000;
/** 256 KB: fits 1000 user_ids × ~250 bytes with headroom. Prevents memory exhaustion.
 *  Measured in real UTF-8 bytes; string.length counts UTF-16 code units which
 *  under-counts emoji-heavy payloads (each surrogate pair = 4 bytes). */
const MAX_BODY_BYTES = 256_000;
const BODY_LENGTH_ENCODER = new TextEncoder();

type NotificationType = "info" | "success" | "warning" | "error" | "system";

interface SendPushPayload {
  user_ids: string[];
  title: string;
  body?: string;
  type?: NotificationType;
}

interface ExpoMessage {
  to: string;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
}

interface ExpoTicket {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
}

interface ExpoResponse {
  data: ExpoTicket[];
}

// UUID regex (v1-v7 compatible)
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_TYPES: NotificationType[] = [
  "info",
  "success",
  "warning",
  "error",
  "system",
];

/** Constant-time string comparison to prevent timing attacks on service key */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  // Deno supports crypto.subtle.timingSafeEqual
  if (typeof crypto !== "undefined" && crypto.subtle && "timingSafeEqual" in crypto.subtle) {
    return (crypto.subtle as unknown as { timingSafeEqual(a: BufferSource, b: BufferSource): boolean })
      .timingSafeEqual(bufA, bufB);
  }
  // Fallback: XOR compare (still constant-time for equal lengths)
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

// send-push is server-to-server only (service-role bearer required); no
// browser callers, so envelopeOk/Error are intentionally invoked WITHOUT an
// `origin` argument and no OPTIONS preflight is provided.

/** Best-effort log_event RPC call (level=error). Never throws.
 *
 * Note: previously called a non-existent `log_error` RPC, which silently failed
 * with PGRST202 on every invocation, leaving all error catches in this file
 * with no DB-backed fallback (only ephemeral Edge platform stdout). Aligned to
 * the `log_event` pattern used by the storage Edge Functions (db-review Wave 2).
 *
 * supabase-js `.rpc()` resolves with `{error}` on RPC-level failures (PGRST202
 * function-not-found, signature drift, validator raises) and only throws on
 * transport failures. The destructure + console.error guard surfaces the
 * RPC-level error class that the try/catch alone would silently swallow.
 */
async function logError(
  serviceClient: ReturnType<typeof createServiceClient>,
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  try {
    const { error: logErr } = await serviceClient.rpc("log_event", {
      p_level: "error",
      p_source: source,
      p_message: message.slice(0, 500),
      p_context: context ?? {},
    });
    if (logErr) {
      console.error(`[log_event] ${source}: ${logErr.message ?? String(logErr)}`);
    }
  } catch {
    // Last-resort: console only
    console.error(`[log_event fallback] ${source}: ${message}`);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return envelopeError("VAL_001", "Method not allowed", 405);
  }

  // ----------------------------------------------------------------
  // Auth: service-role only (constant-time compare)
  // ----------------------------------------------------------------
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) {
    console.error("[send-push] SUPABASE_SERVICE_ROLE_KEY not configured");
    return envelopeError("CFG_001", "Service misconfigured", 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!bearer || !timingSafeEqual(bearer, serviceRoleKey)) {
    return envelopeError("AUTH_001", "Unauthorized", 401);
  }

  // ----------------------------------------------------------------
  // Body size cap + parse (defense-in-depth: service-role bounded but still capped)
  // ----------------------------------------------------------------
  let payload: SendPushPayload;
  try {
    const raw = await req.text();
    if (BODY_LENGTH_ENCODER.encode(raw).byteLength > MAX_BODY_BYTES) {
      return envelopeError("VAL_005", "Payload too large", 413);
    }
    payload = JSON.parse(raw) as SendPushPayload;
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400);
  }

  const { title, body, type = "info" } = payload;
  let { user_ids } = payload;

  if (!Array.isArray(user_ids) || user_ids.length === 0) {
    return envelopeError("VAL_002", "user_ids must be a non-empty array", 400);
  }
  if (user_ids.some((id) => typeof id !== "string" || !UUID_RE.test(id))) {
    return envelopeError("VAL_003", "All user_ids must be valid UUIDs", 400);
  }
  if (!title || typeof title !== "string" || title.trim() === "") {
    return envelopeError("VAL_004", "title must be a non-empty string", 400);
  }
  if (!VALID_TYPES.includes(type)) {
    return envelopeError(
      "VAL_006",
      `type must be one of: ${VALID_TYPES.join(", ")}`,
      400,
    );
  }

  // Dedup and cap (S11)
  user_ids = [...new Set(user_ids)].slice(0, MAX_USER_IDS);

  const serviceClient = createServiceClient();

  // ----------------------------------------------------------------
  // Step 1: bulk_insert_notifications RPC (C2: RPC-first)
  // Returns {data: [{id, user_id}], error: null}
  // ----------------------------------------------------------------
  const notificationRows = user_ids.map((user_id) => ({
    user_id,
    title: title.trim(),
    body: body?.trim() ?? null,
    type,
    metadata: {},
  }));

  const { data: insertResult, error: insertError } = await serviceClient
    .rpc("bulk_insert_notifications", { p_rows: notificationRows });

  if (insertError || !insertResult) {
    console.error("[send-push] Failed to insert notifications:", insertError);
    await logError(serviceClient, "send-push", "bulk_insert_notifications failed", {
      error: insertError?.message,
      user_count: user_ids.length,
    });
    return envelopeError("DB_001", "Failed to create notification records", 500);
  }

  // Build user_id -> notification_id map (C1: correct mapping)
  const inserted: Array<{ id: number; user_id: string }> = insertResult.data ?? [];
  const idByUser = new Map<string, number>();
  for (const row of inserted) {
    idByUser.set(row.user_id, row.id);
  }
  const notification_ids = inserted.map((r) => r.id);

  // ----------------------------------------------------------------
  // Step 2: get_push_tokens_for_users RPC (C2: RPC-first)
  // ----------------------------------------------------------------
  let tokenRows: Array<{ token: string; platform: string; user_id: string }> =
    [];
  try {
    const { data: tokenResult, error: tokenError } = await serviceClient
      .rpc("get_push_tokens_for_users", { p_user_ids: user_ids });

    if (tokenError) throw tokenError;
    // get_push_tokens_for_users returns an unwrapped json array (unlike bulk_insert_notifications above).
    tokenRows = (tokenResult as Array<{ token: string; platform: string; user_id: string }> | null) ?? [];
  } catch (err) {
    console.error("[send-push] Failed to fetch push tokens:", err);
    await logError(serviceClient, "send-push", "get_push_tokens_for_users failed", {
      error: err instanceof Error ? err.message : String(err),
      user_count: user_ids.length,
    });
    // Notifications already inserted; return partial success
    return envelopeOk({
      notification_ids,
      recipient_count: user_ids.length,
      sent_count: 0,
    });
  }

  // ----------------------------------------------------------------
  // Step 3: No tokens -> return early
  // ----------------------------------------------------------------
  if (tokenRows.length === 0) {
    return envelopeOk({
      notification_ids,
      recipient_count: user_ids.length,
      sent_count: 0,
    });
  }

  // ----------------------------------------------------------------
  // Step 4: Build Expo messages with correct user_id->notification_id mapping (C1)
  // ----------------------------------------------------------------
  const messages: ExpoMessage[] = tokenRows.map((row) => ({
    to: row.token,
    title: title.trim(),
    ...(body ? { body: body.trim() } : {}),
    data: { type, notification_id: idByUser.get(row.user_id) ?? null },
  }));

  const chunks: ExpoMessage[][] = [];
  for (let i = 0; i < messages.length; i += EXPO_CHUNK_SIZE) {
    chunks.push(messages.slice(i, i + EXPO_CHUNK_SIZE));
  }

  let totalSent = 0;
  const stalePairs: Array<{ user_id: string; token: string }> = [];

  // Parallel chunk dispatch with timeout (S8 + S9)
  const chunkResults = await Promise.allSettled(
    chunks.map(async (chunk, chunkIdx) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), EXPO_FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(chunk),
          signal: controller.signal,
        });

        if (!res.ok) {
          const text = await res.text();
          console.error(
            `[send-push] Expo API error ${res.status}: ${text.slice(0, 200)}`,
          );
          return { sent: 0 };
        }

        const expoBody = (await res.json()) as ExpoResponse;
        const tickets = expoBody.data ?? [];
        let chunkSent = 0;

        // Defensive guard: Expo's contract is one ticket per message in order.
        // If that ever drifts (partial response, upstream change), the
        // chunkStartIdx + idx mapping into tokenRows would assign stale-token
        // rows to the wrong user. Skip stale-token detection for the chunk.
        if (tickets.length !== chunk.length) {
          console.error(
            `[send-push] ticket/chunk length mismatch (${tickets.length}/${chunk.length}); skipping stale-token detection for this chunk`,
          );
          return { sent: tickets.filter((t) => t.status === "ok").length };
        }

        // Map chunk messages back to tokenRows for user_id lookup
        const chunkStartIdx = chunkIdx * EXPO_CHUNK_SIZE;

        tickets.forEach((ticket, idx) => {
          if (ticket.status === "ok") {
            chunkSent++;
          } else if (
            ticket.status === "error" &&
            ticket.details?.error === "DeviceNotRegistered"
          ) {
            const tokenRow = tokenRows[chunkStartIdx + idx];
            if (tokenRow) {
              stalePairs.push({ user_id: tokenRow.user_id, token: tokenRow.token });
            }
          } else {
            console.warn(
              `[send-push] Ticket error for token ${chunk[idx].to}:`,
              ticket.message,
            );
          }
        });

        return { sent: chunkSent };
      } finally {
        clearTimeout(timeout);
      }
    }),
  );

  for (const result of chunkResults) {
    if (result.status === "fulfilled") {
      totalSent += result.value.sent;
    } else {
      console.error("[send-push] Expo POST failed for chunk:", result.reason);
      await logError(serviceClient, "send-push", "Expo chunk failed", {
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    }
  }

  // ----------------------------------------------------------------
  // Step 5: delete_stale_push_tokens RPC scoped by (user_id, token) (S4 + C2)
  // ----------------------------------------------------------------
  if (stalePairs.length > 0) {
    try {
      await serviceClient.rpc("delete_stale_push_tokens", {
        p_pairs: stalePairs,
      });
    } catch (err) {
      console.error("[send-push] Failed to delete stale tokens:", err);
      await logError(serviceClient, "send-push", "delete_stale_push_tokens failed", {
        error: err instanceof Error ? err.message : String(err),
        pair_count: stalePairs.length,
      });
    }
  }

  // ----------------------------------------------------------------
  // Step 6: Audit log (best-effort)
  // ----------------------------------------------------------------
  try {
    await serviceClient.rpc("log_audit_event", {
      p_user_id: null,
      p_action: "push_notification_sent",
      p_entity_type: "notifications",
      p_entity_id: null,
      p_before_data: null,
      p_after_data: {
        notification_ids,
        recipient_count: user_ids.length,
        sent_count: totalSent,
      },
    });
  } catch (err) {
    console.warn("[send-push] Audit log failed (non-blocking):", err);
  }

  return envelopeOk({
    notification_ids,
    recipient_count: user_ids.length,
    sent_count: totalSent,
  });
});
