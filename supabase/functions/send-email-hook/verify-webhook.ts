/**
 * Standard Webhooks signature verification for the GoTrue Send Email Hook.
 *
 * This is the SOLE authentication for the hook: config.toml sets verify_jwt=false
 * (B4), so the endpoint is publicly reachable. The HMAC signature is the only
 * thing standing between an attacker and the ability to make this function send
 * arbitrary email. It MUST fail closed.
 *
 * Spec: https://www.standardwebhooks.com/ (GoTrue's hook secret format).
 *   - Secret format: "v1,whsec_<base64>". The HMAC key is the base64-decoded
 *     bytes of the part AFTER "whsec_".
 *   - Signed content: "${webhook-id}.${webhook-timestamp}.${rawBody}".
 *   - Signature header: space-separated list of "v1,<base64sig>" entries
 *     (a payload may carry multiple signatures during key rotation). The
 *     request is valid if ANY entry matches.
 *   - Replay protection: reject if |now - timestamp| exceeds the tolerance.
 *
 * Pure + dependency-free (Web Crypto only) so it is unit-testable without a
 * server, a request object, or env. The orchestrator (index.ts) reads the raw
 * body via the body cap, then calls this over that exact raw string.
 */

/** Replay tolerance: reject timestamps more than 5 minutes from now. */
const TOLERANCE_SECONDS = 5 * 60;

const SECRET_PREFIX = "v1,whsec_";
const ENCODER = new TextEncoder();

export type WebhookHeaders = {
  /** `webhook-id` header. */
  id: string | null;
  /** `webhook-timestamp` header (unix seconds, as a string). */
  timestamp: string | null;
  /** `webhook-signature` header: space-separated `v1,<base64>` entries. */
  signature: string | null;
};

export type VerifyResult = { valid: true } | { valid: false; reason: string };

/**
 * Constant-time comparison of two equal-or-unequal-length strings.
 *
 * A naive `a === b` short-circuits on the first differing byte, leaking the
 * length of the matching prefix via timing. We compare every byte and OR the
 * differences so total work is independent of where the first mismatch is.
 * Length mismatch is folded into the accumulator (never an early return).
 */
function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = ENCODER.encode(a);
  const bBytes = ENCODER.encode(b);
  // Walk the longer of the two so a length difference cannot early-exit.
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

/** Decode the `v1,whsec_<base64>` secret into the raw HMAC key bytes. */
function decodeSecret(secret: string): Uint8Array {
  // Accept both the full "v1,whsec_<base64>" and the bare "whsec_<base64>"
  // forms; some tooling stores one, some the other.
  let base64: string;
  if (secret.startsWith(SECRET_PREFIX)) {
    base64 = secret.slice(SECRET_PREFIX.length);
  } else if (secret.startsWith("whsec_")) {
    base64 = secret.slice("whsec_".length);
  } else {
    // No recognized prefix: treat the whole value as the base64 key. This keeps
    // verification working if a future secret format drops the prefix, rather
    // than silently failing closed for the wrong reason.
    base64 = secret;
  }
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/**
 * Verify a Standard Webhooks signature.
 *
 * @param rawBody  The exact request body bytes as a string (NOT re-serialized
 *                 JSON; signature is over the raw bytes the sender signed).
 * @param headers  The three webhook-* headers.
 * @param secret   The hook secret ("v1,whsec_<base64>").
 * @returns        `{ valid: true }` or `{ valid: false, reason }`. The reason is
 *                 safe to log (no secret material, no token).
 */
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

  // Replay window: reject stale or future-dated timestamps.
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) {
    return { valid: false, reason: "invalid_timestamp" };
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) {
    return { valid: false, reason: "timestamp_out_of_tolerance" };
  }

  // Compute the expected signature over "${id}.${timestamp}.${body}".
  let expected: string;
  try {
    const keyBytes = decodeSecret(secret);
    // .buffer is typed ArrayBufferLike (could be SharedArrayBuffer); importKey
    // wants a concrete ArrayBuffer. atob-derived bytes are never shared, so the
    // cast is safe and avoids a copy.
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
    // A malformed secret (bad base64, etc.) is a verification failure, not a
    // crash. Fail closed. Do NOT include the underlying error (may echo secret).
    return { valid: false, reason: "secret_decode_failed" };
  }

  // The header may carry multiple space-separated "v1,<sig>" entries. Match any.
  // Each entry is "<version>,<base64sig>"; we only support v1.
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
