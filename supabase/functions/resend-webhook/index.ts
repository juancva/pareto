import { corsHeaders } from "../_shared/cors.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import {
  checkRateLimit,
  rateLimitHeaders,
  rateLimitKeyFromRequest,
} from "../_shared/rate-limit.ts";
import { verifySvixRequest } from "./verify-svix-request.ts";
import type { Database, Json } from "../_shared/database.types.ts";

const RATE_LIMIT_CONFIG = { maxRequests: 60, windowSeconds: 60 };

const MAX_BODY_BYTES = 64_000;

const EVENT_TYPE_MAP: Record<string, string> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "delivery_delayed",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
};

type ResendEvent = { type?: unknown; data?: { email_id?: unknown }; created_at?: unknown };

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

function toEmailEvent(event: ResendEvent, sentAtSeconds: number) {
  const eventType = EVENT_TYPE_MAP[text(event.type) ?? ""];
  const emailId = text(event.data?.email_id);
  if (!eventType || !emailId) return null;

  return {
    p_email_id: emailId,
    p_event_type: eventType,
    p_occurred_at: text(event.created_at) ?? new Date(sentAtSeconds * 1000).toISOString(),
    p_payload: event as unknown as Json,
  };
}

type RecordEmailEventArgs = Database["public"]["Functions"]["record_email_event"]["Args"];

async function recordEmailEvent(
  args: RecordEmailEventArgs,
): Promise<{ ok: true; recorded: boolean } | { ok: false }> {
  const label = `type=${args.p_event_type} svixId=${args.p_svix_id}`;
  try {
    const { data, error } = await createServiceClient().rpc("record_email_event", args);
    if (error) {
      console.error(`[resend-webhook] record_email_event failed: code=${error.code} ${label}`);
      return { ok: false };
    }
    return { ok: true, recorded: data === true };
  } catch (err) {
    console.error(
      `[resend-webhook] Unexpected error recording event: ${label}: ` +
        `${err instanceof Error ? err.message : "unknown"}`,
    );
    return { ok: false };
  }
}

export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return envelopeError("VAL_001", "Method not allowed", 405, { origin });
  }

  const rlKey = rateLimitKeyFromRequest(req, "resend-webhook");
  if (!rlKey) {
    return envelopeError("VAL_006", "Missing client IP header", 400, { origin });
  }
  const rlResult = checkRateLimit(rlKey, RATE_LIMIT_CONFIG);
  if (!rlResult.allowed) {
    return new Response(
      JSON.stringify({ data: null, error: { code: "RATE_001", message: "Too many requests" } }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders(origin),
          ...rateLimitHeaders(rlResult),
        },
      },
    );
  }

  const cap = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!cap.ok) {
    return envelopeError("VAL_005", "Payload too large", 413, { origin });
  }
  const rawBody = cap.raw;

  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  if (!secret) {
    console.error(
      "[resend-webhook] RESEND_WEBHOOK_SECRET is not set. Refusing to process " +
        "an unverifiable webhook. Set it via `supabase secrets set`.",
    );
    return envelopeError("CONFIG_001", "Webhook secret not configured", 500, { origin });
  }

  const check = await verifySvixRequest(req.headers, rawBody, secret);
  if (!check.ok) {
    return envelopeError("AUTH_002", check.message, 401, { origin });
  }
  const { svixId, sentAtSeconds } = check;

  let event: ResendEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400, { origin });
  }

  const email = toEmailEvent(event, sentAtSeconds);
  if (!email) {
    console.warn(
      `[resend-webhook] Ignoring event: type=${text(event.type) ?? "<none>"} ` +
        `hasEmailId=${text(event.data?.email_id) !== null} svixId=${svixId}`,
    );
    return envelopeOk({ recorded: false, ignored: true }, { origin });
  }

  const outcome = await recordEmailEvent({ ...email, p_svix_id: svixId });
  if (!outcome.ok) {
    return envelopeError("DB_001", "Failed to record event", 500, { origin });
  }
  return envelopeOk({ recorded: outcome.recorded }, { origin });
}

if (!Deno.env.get("RESEND_WEBHOOK_TEST")) {
  Deno.serve(handler);
}
