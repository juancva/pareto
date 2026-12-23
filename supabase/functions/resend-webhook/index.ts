import { corsHeaders } from "../_shared/cors.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import {
  checkRateLimit,
  rateLimitHeaders,
  rateLimitKeyFromRequest,
} from "../_shared/rate-limit.ts";
import { makeTrackError, trackUnverifiedWebhook } from "../_shared/track-error.ts";
import { verifySvixRequest } from "./verify-svix-request.ts";
import type { Database, Json } from "../_shared/database.types.ts";

const SOURCE = "resend-webhook";
const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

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

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

function readEvent(event: Json) {
  const { type, data, created_at } = isRecord(event) ? event : {};
  return {
    type: text(type),
    emailId: isRecord(data) ? text(data.email_id) : null,
    createdAt: text(created_at),
  };
}

function toEmailEvent(event: Json, sentAtSeconds: number) {
  const { type, emailId, createdAt } = readEvent(event);
  const eventType = EVENT_TYPE_MAP[type ?? ""];
  if (!eventType || !emailId) return null;

  return {
    p_email_id: emailId,
    p_event_type: eventType,
    p_occurred_at: createdAt ?? new Date(sentAtSeconds * 1000).toISOString(),
    p_payload: event,
  };
}

type RecordEmailEventArgs = Database["public"]["Functions"]["record_email_event"]["Args"];

async function recordEmailEvent(
  args: RecordEmailEventArgs,
): Promise<{ ok: true; recorded: boolean } | { ok: false }> {
  const event = { type: args.p_event_type, svix_id: args.p_svix_id };
  try {
    const { data, error } = await admin.rpc("record_email_event", args);
    if (error) {
      trackError("record_email_event failed", { ...event, code: error.code, error: error.message });
      return { ok: false };
    }
    return { ok: true, recorded: data === true };
  } catch (err) {
    trackError("record_email_event failed", {
      ...event,
      error: err instanceof Error ? err.message : String(err),
    });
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
    trackUnverifiedWebhook(SOURCE, trackError, "RESEND_WEBHOOK_SECRET is not set");
    return envelopeError("CONFIG_001", "Webhook secret not configured", 500, { origin });
  }

  const check = await verifySvixRequest(req.headers, rawBody, secret);
  if (!check.ok) {
    trackUnverifiedWebhook(SOURCE, trackError, check.message);
    return envelopeError("AUTH_002", check.message, 401, { origin });
  }
  const { svixId, sentAtSeconds } = check;

  let event: Json;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400, { origin });
  }

  const email = toEmailEvent(event, sentAtSeconds);
  if (!email) {
    const { type, emailId } = readEvent(event);
    console.warn(
      `[resend-webhook] Ignoring event: type=${type ?? "<none>"} ` +
        `hasEmailId=${emailId !== null} svixId=${svixId}`,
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
