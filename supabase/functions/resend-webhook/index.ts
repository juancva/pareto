import { readWithBodyCap } from "../_shared/body-cap.ts";
import type { Json } from "../_shared/database.types.ts";
import { endpoint } from "../_shared/endpoint.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { trackUnverifiedWebhook } from "../_shared/track-error.ts";
import { verifyWebhook } from "../_shared/verify-webhook.ts";

const SOURCE = "resend-webhook";

const MAX_BODY_BYTES = 64_000;

const FAILURES = new Map<unknown, string>([
  ["email.bounced", "an email bounced"],
  ["email.complained", "an email was marked as spam"],
  ["email.failed", "an email failed"],
  ["email.suppressed", "an email was suppressed"],
]);

export const handler = endpoint(SOURCE, async (req, { trackError, requireAlert }) => {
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

  const { type, data } = isRecord(event) ? event : {};
  const failure = FAILURES.get(type);
  if (!failure) return envelopeOk({ alerted: false });

  await requireAlert(failure, {
    email_id: isRecord(data) ? data.email_id : undefined,
    svix_id: verification.id,
  });
  return envelopeOk({ alerted: true });
});

if (import.meta.main) Deno.serve(handler);
