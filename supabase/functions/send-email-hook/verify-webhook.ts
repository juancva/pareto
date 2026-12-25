import {
  type VerifyResult,
  verifyWebhook,
  type WebhookHeaders,
} from "../_shared/verify-webhook.ts";

export type { WebhookHeaders };

const SUPABASE_SECRET_VERSION = "v1,";

export function verifyStandardWebhook(
  rawBody: string,
  headers: WebhookHeaders,
  secret: string,
): Promise<VerifyResult> {
  const isVersioned = secret.startsWith(`${SUPABASE_SECRET_VERSION}whsec_`);
  return verifyWebhook(
    rawBody,
    headers,
    isVersioned ? secret.slice(SUPABASE_SECRET_VERSION.length) : secret,
  );
}
