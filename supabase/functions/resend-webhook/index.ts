import { readWithBodyCap } from "../_shared/body-cap.ts";
import type { Json } from "../_shared/database.types.ts";
import { endpoint } from "../_shared/endpoint.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { trackUnverifiedWebhook } from "../_shared/track-error.ts";
import { verifyWebhook } from "../_shared/verify-webhook.ts";

const SOURCE = "resend-webhook";

const MAX_BODY_BYTES = 64_000;

const EVENT_TYPE_MAP: Record<string, string> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "delivery_delayed",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
  "email.suppressed": "suppressed",
};

const NEEDS_ATTENTION = new Set(["bounced", "complained", "failed", "suppressed"]);

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

function readEvent(event: Json) {
  const { type, data, created_at } = isRecord(event) ? event : {};
  return {
    eventType: EVENT_TYPE_MAP[text(type) ?? ""],
    emailId: isRecord(data) ? text(data.email_id) : null,
    createdAt: text(created_at),
  };
}

export const handler = endpoint(SOURCE, async (req, { admin, trackError }) => {
  const cap = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!cap.ok) {
    return envelopeError("payload_too_large", "Payload too large", 413);
  }

  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET") ?? "";
  const verification = await verifyWebhook(req.headers, "svix", cap.raw, secret);
  if (!verification.valid) {
    trackUnverifiedWebhook(SOURCE, trackError, verification.reason);
    return envelopeError("invalid_signature", "Invalid signature", 401);
  }

  let event: Json;
  try {
    event = JSON.parse(cap.raw);
  } catch {
    return envelopeError("invalid_body", "Invalid JSON body", 400);
  }

  const { eventType, emailId, createdAt } = readEvent(event);
  if (!eventType) return envelopeOk({ recorded: false, ignored: true });

  const about = { type: eventType, svix_id: verification.id };
  if (!emailId) {
    trackError("an email event names no email", about);
    return envelopeOk({ recorded: false, ignored: true });
  }

  const { data: isNew, error } = await admin.rpc("record_email_event", {
    p_svix_id: verification.id,
    p_email_id: emailId,
    p_event_type: eventType,
    p_occurred_at: createdAt ?? new Date(verification.sentAtSeconds * 1000).toISOString(),
  });
  if (error) {
    trackError("record_email_event failed", { ...about, code: error.code, error: error.message });
    return envelopeError("event_not_recorded", "Failed to record event", 500);
  }
  if (isNew && NEEDS_ATTENTION.has(eventType)) {
    trackError(`an email ${eventType}`, { email_id: emailId });
  }
  return envelopeOk({ recorded: isNew });
});

if (import.meta.main) Deno.serve(handler);
