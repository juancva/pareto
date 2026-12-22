const TOLERANCE_SECONDS = 5 * 60;

const SECRET_PREFIX = "v1,whsec_";
const ENCODER = new TextEncoder();

export type WebhookHeaders = {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
};

export type VerifyResult = { valid: true } | { valid: false; reason: string };

// WHY: compare every byte, because an early return leaks the signature through timing.
function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = ENCODER.encode(a);
  const bBytes = ENCODER.encode(b);
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function decodeSecret(secret: string): Uint8Array {
  let base64: string;
  if (secret.startsWith(SECRET_PREFIX)) {
    base64 = secret.slice(SECRET_PREFIX.length);
  } else if (secret.startsWith("whsec_")) {
    base64 = secret.slice("whsec_".length);
  } else {
    base64 = secret;
  }
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export async function verifyStandardWebhook(
  rawBody: string,
  headers: WebhookHeaders,
  secret: string,
): Promise<VerifyResult> {
  if (!secret) {
    return { valid: false, reason: "missing_secret" };
  }
  const { id, timestamp, signature } = headers;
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
      keyBytes.buffer as ArrayBuffer,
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
    // WHY: do not log this error, because it can echo the secret.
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
      return { valid: true };
    }
  }

  return { valid: false, reason: "signature_mismatch" };
}
