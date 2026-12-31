import { readWithBodyCap } from "../_shared/body-cap.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { makeTrackError, trackUnverifiedWebhook } from "../_shared/track-error.ts";
import { verifyWebhook } from "../_shared/verify-webhook.ts";
import type { Database, Json } from "../_shared/database.types.ts";

const SOURCE = "resend-webhook";
const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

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

const NEEDS_ATTENTION = new Set(["bounced", "complained"]);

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
  if (req.method !== "POST") {
    return envelopeError("method_not_allowed", "Method not allowed", 405);
  }

  const cap = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!cap.ok) {
    return envelopeError("payload_too_large", "Payload too large", 413);
  }
  const rawBody = cap.raw;

  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET") ?? "";
  const verification = await verifyWebhook(req.headers, "svix", rawBody, secret);
  if (!verification.valid) {
    trackUnverifiedWebhook(SOURCE, trackError, verification.reason);
    return envelopeError("invalid_signature", "Invalid signature", 401);
  }
  const { id: svixId, sentAtSeconds } = verification;

  let event: Json;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400);
  }

  const email = toEmailEvent(event, sentAtSeconds);
  if (!email) {
    const { type, emailId } = readEvent(event);
    console.warn(
      `[resend-webhook] Ignoring event: type=${type ?? "<none>"} ` +
        `hasEmailId=${emailId !== null} svixId=${svixId}`,
    );
    return envelopeOk({ recorded: false, ignored: true });
  }

  const outcome = await recordEmailEvent({ ...email, p_svix_id: svixId });
  if (!outcome.ok) {
    return envelopeError("event_not_recorded", "Failed to record event", 500);
  }
  if (outcome.recorded && NEEDS_ATTENTION.has(email.p_event_type)) {
    trackError(`an email ${email.p_event_type}`, { email_id: email.p_email_id });
  }
  return envelopeOk({ recorded: outcome.recorded });
}

if (!Deno.env.get("RESEND_WEBHOOK_TEST")) {
  Deno.serve(handler);
}
