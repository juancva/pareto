import { verifyWebhook, type WebhookRefusal } from "../_shared/verify-webhook.ts";

const REFUSAL_MESSAGES: Record<WebhookRefusal, string> = {
  missing_secret: "Signature verification failed",
  missing_headers: "Missing Svix signature headers",
  invalid_timestamp: "Invalid Svix timestamp",
  timestamp_out_of_tolerance: "Webhook timestamp outside tolerance",
  secret_decode_failed: "Signature verification failed",
  signature_mismatch: "Signature verification failed",
};

export type SvixCheck =
  { ok: true; svixId: string; sentAtSeconds: number } | { ok: false; message: string };

export async function verifySvixRequest(
  headers: Headers,
  rawBody: string,
  secret: string,
): Promise<SvixCheck> {
  const svixId = headers.get("svix-id") ?? "";
  const timestamp = headers.get("svix-timestamp") ?? "";
  const signature = headers.get("svix-signature");

  const check = await verifyWebhook(rawBody, { id: svixId, timestamp, signature }, secret);
  return check.valid
    ? { ok: true, svixId, sentAtSeconds: Number(timestamp) }
    : { ok: false, message: REFUSAL_MESSAGES[check.reason] };
}
