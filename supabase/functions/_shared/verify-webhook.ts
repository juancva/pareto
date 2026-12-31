import { timingSafeEqual } from "./timing-safe-equal.ts";

const TOLERANCE_SECONDS = 5 * 60;

const SECRET_PREFIX = "whsec_";
const ENCODER = new TextEncoder();

type WebhookRefusal =
  | "missing_secret"
  | "missing_headers"
  | "invalid_timestamp"
  | "timestamp_out_of_tolerance"
  | "secret_decode_failed"
  | "signature_mismatch";

type VerifyResult =
  { valid: true; id: string; sentAtSeconds: number } | { valid: false; reason: WebhookRefusal };

function decodeSecret(secret: string): Uint8Array<ArrayBuffer> {
  const base64 = secret.startsWith(SECRET_PREFIX) ? secret.slice(SECRET_PREFIX.length) : secret;
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export async function verifyWebhook(
  headers: Headers,
  prefix: "svix" | "webhook",
  rawBody: string,
  secret: string,
): Promise<VerifyResult> {
  if (!secret) {
    return { valid: false, reason: "missing_secret" };
  }
  const id = headers.get(`${prefix}-id`);
  const timestamp = headers.get(`${prefix}-timestamp`);
  const signature = headers.get(`${prefix}-signature`);
  if (!id || !timestamp || !signature) {
    return { valid: false, reason: "missing_headers" };
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) {
    return { valid: false, reason: "invalid_timestamp" };
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) {
    return { valid: false, reason: "timestamp_out_of_tolerance" };
  }

  let expected: string;
  try {
    const keyBytes = decodeSecret(secret);
    const key = await crypto.subtle.importKey(
      "raw",
      keyBytes.buffer,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signedContent = `${id}.${timestamp}.${rawBody}`;
    const mac = new Uint8Array(
      await crypto.subtle.sign("HMAC", key, ENCODER.encode(signedContent)),
    );
    expected = btoa(String.fromCharCode(...mac));
  } catch {
    return { valid: false, reason: "secret_decode_failed" };
  }

  const entries = signature.split(" ");
  for (const entry of entries) {
    const commaIdx = entry.indexOf(",");
    if (commaIdx === -1) continue;
    const version = entry.slice(0, commaIdx);
    const provided = entry.slice(commaIdx + 1);
    if (version !== "v1") continue;
    if (timingSafeEqual(provided, expected)) {
      return { valid: true, id, sentAtSeconds: ts };
    }
  }

  return { valid: false, reason: "signature_mismatch" };
}
