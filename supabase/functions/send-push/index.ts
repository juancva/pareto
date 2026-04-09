/**
 * Edge Function: POST /send-push
 *
 * Server-to-server only. Inserts notification rows then batches to Expo Push API.
 *
 * Auth: requires Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>.
 * User JWTs are explicitly rejected — this function is only callable from
 * trusted server-side code (another Edge Function, a cron job, or the send-email
 * function). It writes directly to the notifications table via service_role,
 * which bypasses RLS.
 *
 * Flow:
 *   1. Validate service-role bearer token
 *   2. Validate and parse request body
 *   3. INSERT notification rows for all user_ids (service_role, bypasses RLS)
 *   4. SELECT push tokens for those users
 *   5. Batch POST to Expo Push API (chunks of 100)
 *   6. Clean up DeviceNotRegistered tokens
 *   7. Audit log (best-effort)
 *   8. Return { data: { notification_ids, recipient_count, sent_count }, error: null }
 */

import { createServiceClient } from "../_shared/supabase-client.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_CHUNK_SIZE = 100;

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

// UUID v4 regex for basic validation
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_TYPES: NotificationType[] = [
  "info",
  "success",
  "warning",
  "error",
  "system",
];

function jsonError(
  code: string,
  message: string,
  status: number,
): Response {
  return new Response(
    JSON.stringify({ data: null, error: { code, message } }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}

function jsonOk(data: unknown): Response {
  return new Response(
    JSON.stringify({ data, error: null }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

Deno.serve(async (req) => {
  // Method guard (no CORS preflight — server-to-server only)
  if (req.method !== "POST") {
    return jsonError("VAL_001", "Method not allowed", 405);
  }

  // ----------------------------------------------------------------
  // Auth: service-role only. Validate that the bearer token matches
  // SUPABASE_SERVICE_ROLE_KEY. User JWTs are rejected here — they are
  // shorter and structurally different but we compare the raw value to
  // the known service_role key for simplicity and security.
  // ----------------------------------------------------------------
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) {
    console.error("[send-push] SUPABASE_SERVICE_ROLE_KEY not configured");
    return jsonError("CFG_001", "Service misconfigured", 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!bearer || bearer !== serviceRoleKey) {
    return jsonError("AUTH_001", "Unauthorized", 401);
  }

  // ----------------------------------------------------------------
  // Parse and validate body
  // ----------------------------------------------------------------
  let payload: SendPushPayload;
  try {
    payload = await req.json() as SendPushPayload;
  } catch {
    return jsonError("VAL_001", "Invalid JSON body", 400);
  }

  const { user_ids, title, body, type = "info" } = payload;

  if (!Array.isArray(user_ids) || user_ids.length === 0) {
    return jsonError("VAL_002", "user_ids must be a non-empty array", 400);
  }
  if (user_ids.some((id) => typeof id !== "string" || !UUID_RE.test(id))) {
    return jsonError("VAL_003", "All user_ids must be valid UUIDs", 400);
  }
  if (!title || typeof title !== "string" || title.trim() === "") {
    return jsonError("VAL_004", "title must be a non-empty string", 400);
  }
  if (!VALID_TYPES.includes(type)) {
    return jsonError(
      "VAL_005",
      `type must be one of: ${VALID_TYPES.join(", ")}`,
      400,
    );
  }

  const serviceClient = createServiceClient();

  // ----------------------------------------------------------------
  // Step 1: INSERT notification rows first (before push delivery)
  // If push delivery fails, the notifications are still persisted.
  // ----------------------------------------------------------------
  const notificationRows = user_ids.map((user_id) => ({
    user_id,
    title: title.trim(),
    body: body?.trim() ?? null,
    type,
    metadata: {},
  }));

  const { data: insertedRows, error: insertError } = await serviceClient
    .from("notifications")
    .insert(notificationRows)
    .select("id");

  if (insertError || !insertedRows) {
    console.error("[send-push] Failed to insert notifications:", insertError);
    return jsonError("DB_001", "Failed to create notification records", 500);
  }

  const notification_ids = insertedRows.map((r: { id: number }) => r.id);

  // ----------------------------------------------------------------
  // Step 2: SELECT push tokens for the target users
  // ----------------------------------------------------------------
  let tokenRows: Array<{ token: string; platform: string; user_id: string }> =
    [];
  try {
    const { data: tokens, error: tokenError } = await serviceClient
      .from("push_tokens")
      .select("token, platform, user_id")
      .in("user_id", user_ids);

    if (tokenError) throw tokenError;
    tokenRows = tokens ?? [];
  } catch (err) {
    console.error("[send-push] Failed to fetch push tokens:", err);
    // Notifications already inserted — return partial success
    return jsonOk({
      notification_ids,
      recipient_count: user_ids.length,
      sent_count: 0,
    });
  }

  // ----------------------------------------------------------------
  // Step 3: No tokens → return early with sent_count 0
  // ----------------------------------------------------------------
  if (tokenRows.length === 0) {
    return jsonOk({
      notification_ids,
      recipient_count: user_ids.length,
      sent_count: 0,
    });
  }

  // ----------------------------------------------------------------
  // Step 4: Build Expo messages and batch POST in chunks of 100
  // ----------------------------------------------------------------
  const messages: ExpoMessage[] = tokenRows.map((row, i) => ({
    to: row.token,
    title: title.trim(),
    ...(body ? { body: body.trim() } : {}),
    data: { type, notification_id: notification_ids[i] ?? null },
  }));

  const chunks: ExpoMessage[][] = [];
  for (let i = 0; i < messages.length; i += EXPO_CHUNK_SIZE) {
    chunks.push(messages.slice(i, i + EXPO_CHUNK_SIZE));
  }

  let totalSent = 0;
  const staleTokens: string[] = [];

  for (const chunk of chunks) {
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });

      if (!res.ok) {
        const text = await res.text();
        console.error(
          `[send-push] Expo API error ${res.status}: ${text.slice(0, 200)}`,
        );
        continue;
      }

      const expoBody = (await res.json()) as ExpoResponse;
      const tickets = expoBody.data ?? [];

      tickets.forEach((ticket, idx) => {
        if (ticket.status === "ok") {
          totalSent++;
        } else if (
          ticket.status === "error" &&
          ticket.details?.error === "DeviceNotRegistered"
        ) {
          staleTokens.push(chunk[idx].to);
        } else {
          console.warn(
            `[send-push] Ticket error for token ${chunk[idx].to}:`,
            ticket.message,
          );
        }
      });
    } catch (err) {
      console.error("[send-push] Expo POST failed for chunk:", err);
    }
  }

  // ----------------------------------------------------------------
  // Step 5: Clean up DeviceNotRegistered tokens
  // ----------------------------------------------------------------
  if (staleTokens.length > 0) {
    try {
      await serviceClient
        .from("push_tokens")
        .delete()
        .in("token", staleTokens);
    } catch (err) {
      console.error("[send-push] Failed to delete stale tokens:", err);
    }
  }

  // ----------------------------------------------------------------
  // Step 6: Audit log (best-effort — log_audit_event RPC exists in this repo)
  // Signature: log_audit_event(p_user_id, p_action, p_entity_type?,
  //            p_entity_id?, p_before_data?, p_after_data?, p_ip_address?)
  // ----------------------------------------------------------------
  try {
    await serviceClient.rpc("log_audit_event", {
      p_user_id: null, // system/server-initiated — no calling user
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
    // Non-blocking — audit failure must never break the delivery response
    console.warn("[send-push] Audit log failed (non-blocking):", err);
  }

  return jsonOk({
    notification_ids,
    recipient_count: user_ids.length,
    sent_count: totalSent,
  });
});
