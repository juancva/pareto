/**
 * Edge Function: POST /functions/v1/resend-webhook
 *
 * Receives Resend delivery webhooks (Svix-signed), verifies the signature,
 * deduplicates by Svix message id, and records each event via record_email_event.
 *
 * This is the REFERENCE secure-webhook for this template: Stripe / RevenueCat /
 * Twilio receivers reuse the same guard ordering. The ordering itself IS the
 * pattern; each step's comment explains WHY it is where it is, not what it does.
 *
 * ── Secret setup (NOT in .env.local) ──────────────────────────────────────────
 * The Svix signing secret lives in Supabase secrets, never in source or .env.local:
 *
 *   supabase secrets set RESEND_WEBHOOK_SECRET=whsec_<base64> --project-ref <ref>
 *
 * Obtain the secret from the Resend dashboard when registering the endpoint
 * (Webhooks → Add Endpoint → Signing Secret). The endpoint to register is:
 *
 *   https://<project-ref>.supabase.co/functions/v1/resend-webhook
 *
 * Deploy with --no-verify-jwt: webhooks are not JWT-authenticated; their
 * authenticity comes from the Svix HMAC signature, not a bearer token. The JWT
 * gate would reject Resend's unauthenticated POST before signature verification
 * ever runs. Config: supabase/config.toml [functions.resend-webhook] verify_jwt = false.
 *
 * Standards: supabase/webhook-handling (verify → dedup → process),
 * supabase/serverless-webhook-reliability (response-first, waitUntil),
 * global/security-first (timing-safe compare, fail-closed, replay window),
 * global/logging-parameter-sanitizer (no PII/secrets in logs).
 */
import { corsHeaders } from "../_shared/cors.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import {
  checkRateLimit,
  rateLimitHeaders,
  rateLimitKeyFromRequest,
} from "../_shared/rate-limit.ts";
import type { Json } from "../_shared/database.types.ts";

// ── Tunables ──────────────────────────────────────────────────────────────────

/** 60 req / 60 s per source IP. Webhooks burst in batches (Resend can fan out
 *  many events for one campaign), so the ceiling is higher than send-email's
 *  per-user 30/60 s, but still low enough to throttle signature brute-forcing. */
const RATE_LIMIT_CONFIG = { maxRequests: 60, windowSeconds: 60 };

/** 64 KB: Resend event payloads are small (a few KB); this is generous headroom
 *  while still rejecting a memory-exhaustion payload before JSON.parse. */
const MAX_BODY_BYTES = 64_000;

/** ±300 s replay window (Svix/Stripe convention). A captured-and-replayed
 *  payload older than 5 minutes is rejected even if its signature is valid,
 *  bounding the window in which a leaked request body can be reused. */
const REPLAY_WINDOW_SECONDS = 300;

/** Resend prefixes every event type with `email.`. We strip it and map to the
 *  event_type values the C0 CHECK constraint accepts (migration 20260525194545).
 *  Types absent from this map are acknowledged with 200 and ignored (see below):
 *  a 4xx on an unknown type would make Resend retry the same event forever. */
const EVENT_TYPE_MAP: Record<string, string> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "delivery_delayed",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
};

const TEXT_ENCODER = new TextEncoder();

// ── Svix signature verification ─────────────────────────────────────────────

/**
 * Constant-time byte comparison. Returning early on the first mismatched byte
 * leaks, via response timing, HOW MUCH of a forged signature was correct,
 * letting an attacker reconstruct a valid signature byte-by-byte. We always
 * walk the full length and accumulate differences so the time taken does not
 * depend on where (or whether) the inputs diverge. Length mismatch short-circuits
 * to false but is itself not secret (signatures are fixed-width).
 */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

// Returns an ArrayBuffer-backed view (not ArrayBufferLike) so it satisfies the
// Web Crypto BufferSource parameter type under TS strict lib (Uint8Array is
// generic over its backing buffer; crypto.subtle wants a plain ArrayBuffer).
function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verify a Svix-signed payload.
 *
 * Key derivation: the secret is `whsec_<base64>`. The HMAC key is the RAW BYTES
 * obtained by stripping the `whsec_` prefix and base64-decoding the remainder
 * (NOT the literal string). Signing the literal string is the classic Svix
 * footgun: it produces a signature that never matches and silently rejects every
 * real webhook.
 *
 * Signed content: `${svixId}.${svixTimestamp}.${rawBody}` over the EXACT raw
 * request bytes. The signature is sensitive to any byte change, which is why the
 * caller must verify BEFORE JSON.parse (parse + re-serialize would alter
 * whitespace/key-order and break the HMAC).
 *
 * The svix-signature header is a space-delimited list of `v<version>,<base64>`
 * entries; Svix sends multiple during secret rotation. We accept if ANY `v1`
 * entry matches, compared in constant time.
 */
async function verifySvixSignature(params: {
  secret: string;
  svixId: string;
  svixTimestamp: string;
  svixSignatureHeader: string;
  rawBody: string;
}): Promise<boolean> {
  const { secret, svixId, svixTimestamp, svixSignatureHeader, rawBody } = params;

  const base64Secret = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  let keyBytes: Uint8Array<ArrayBuffer>;
  try {
    keyBytes = base64ToBytes(base64Secret);
  } catch {
    // Malformed secret (not valid base64). Treat as a verification failure here;
    // the caller distinguishes "secret unset" (500) from "signature invalid" (401).
    return false;
  }

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const contentBytes = TEXT_ENCODER.encode(signedContent);
  const expectedMac = new Uint8Array(
    await crypto.subtle.sign("HMAC", cryptoKey, contentBytes.buffer as ArrayBuffer),
  );

  // Header form: "v1,<b64> v1,<b64> v2,<b64>". Compare every v1 entry; accept on
  // first constant-time match. We still finish the loop's work per entry to avoid
  // leaking which entry matched, but an early return after a confirmed match is
  // safe (the match itself is the non-secret outcome we are computing).
  const entries = svixSignatureHeader.split(" ").map((s) => s.trim()).filter(Boolean);
  for (const entry of entries) {
    const commaIdx = entry.indexOf(",");
    if (commaIdx === -1) continue;
    const version = entry.slice(0, commaIdx);
    if (version !== "v1") continue;
    const providedB64 = entry.slice(commaIdx + 1);
    let providedBytes: Uint8Array;
    try {
      providedBytes = base64ToBytes(providedB64);
    } catch {
      continue;
    }
    if (timingSafeEqual(expectedMac, providedBytes)) return true;
  }
  return false;
}

// Exported so the Deno test (`test.ts`) can drive it with constructed Request
// objects without binding a socket. The Edge Runtime imports this module and
// runs the `Deno.serve(handler)` call below at load time (unchanged behavior).
export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");

  // ── 1. CORS / method ──────────────────────────────────────────────────────
  // Webhooks are POST. Resend never sends a browser preflight, but we honor
  // OPTIONS for parity with the shared CORS contract and reject anything but
  // POST early so non-webhook traffic never reaches the crypto path.
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return envelopeError("VAL_001", "Method not allowed", 405, { origin });
  }

  // ── 2. Rate limit (source IP, BEFORE signature work) ────────────────────────
  // Placed before the HMAC computation so an attacker cannot use this endpoint as
  // an unbounded signature-guessing oracle (each guess would otherwise cost a full
  // crypto.subtle.sign). Fail closed when no trusted IP header is present: pooling
  // header-less callers into a shared bucket lets an attacker strip headers to ride
  // it and DoS legitimate Resend deliveries. A 400 surfaces a misconfigured upstream
  // loudly instead of degrading silently. Mirrors send-email's VAL_006 pattern.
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

  // ── 3. Read raw body as TEXT, capped ────────────────────────────────────────
  // The signature is computed over the exact raw bytes. We MUST read text (not
  // .json()) and verify the HMAC before parsing: any parse + re-serialize would
  // reorder keys or normalize whitespace and invalidate the signature. The 64 KB
  // cap runs before any further processing to bound memory.
  const cap = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!cap.ok) {
    return envelopeError("VAL_005", "Payload too large", 413, { origin });
  }
  const rawBody = cap.raw;

  // ── 4. Svix signature verification (CRITICAL) ───────────────────────────────
  // 4a. Secret must be configured. If it is missing this is a deployment
  //     misconfiguration, NOT an attacker: respond 500 and log loudly. We never
  //     skip verification to "make local work" (ADR-0109 / resend skill gotcha #6):
  //     a webhook endpoint that accepts unsigned payloads is an open data sink.
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  if (!secret) {
    console.error(
      "[resend-webhook] RESEND_WEBHOOK_SECRET is not set. Refusing to process " +
        "an unverifiable webhook. Set it via `supabase secrets set`.",
    );
    return envelopeError("CONFIG_001", "Webhook secret not configured", 500, { origin });
  }

  // 4b. All three Svix headers must be present. Missing any → 401: an
  //     unsigned/partially-signed request cannot be trusted.
  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return envelopeError("AUTH_002", "Missing Svix signature headers", 401, { origin });
  }

  // 4c. Replay window: reject payloads whose timestamp is outside ±300 s of now.
  //     A valid signature on a 6-minute-old captured request is still a replay;
  //     the window bounds reuse of any intercepted body. Non-numeric timestamp is
  //     itself a malformed/forged header → 401.
  const tsSeconds = Number(svixTimestamp);
  if (!Number.isFinite(tsSeconds)) {
    return envelopeError("AUTH_002", "Invalid Svix timestamp", 401, { origin });
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > REPLAY_WINDOW_SECONDS) {
    return envelopeError("AUTH_002", "Webhook timestamp outside tolerance", 401, { origin });
  }

  // 4d. HMAC verification over the raw bytes. Mismatch → 401.
  const verified = await verifySvixSignature({
    secret,
    svixId,
    svixTimestamp,
    svixSignatureHeader: svixSignature,
    rawBody,
  });
  if (!verified) {
    return envelopeError("AUTH_002", "Signature verification failed", 401, { origin });
  }

  // ── 5. Parse JSON (signature is now verified, so the body is trusted) ────────
  let event: { type?: unknown; data?: { email_id?: unknown }; created_at?: unknown };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400, { origin });
  }

  const eventType = typeof event.type === "string" ? event.type : null;
  const emailId =
    event.data && typeof event.data.email_id === "string" ? event.data.email_id : null;

  // ── 6. Map event type + record (idempotent) ─────────────────────────────────
  // Unknown event type OR missing email_id → acknowledge with 200 and ignore.
  // Returning 4xx here would make Resend retry the same event indefinitely
  // (retry storm) for a class of events we simply do not track. We log and ack.
  const mappedType = eventType ? EVENT_TYPE_MAP[eventType] : undefined;
  if (!mappedType || !emailId) {
    console.warn(
      `[resend-webhook] Ignoring event: type=${eventType ?? "<none>"} ` +
        `hasEmailId=${emailId !== null} svixId=${svixId}`,
    );
    return envelopeOk({ recorded: false, ignored: true }, { origin });
  }

  // occurred_at: prefer the event's own timestamp; fall back to the verified
  // Svix timestamp (already inside the replay window) when created_at is absent.
  const occurredAt =
    typeof event.created_at === "string"
      ? event.created_at
      : new Date(tsSeconds * 1000).toISOString();

  // record_email_event dedups by svix_id (UNIQUE + ON CONFLICT DO NOTHING) and
  // returns false for a duplicate. Service-role client: the RPC is SECURITY
  // DEFINER + gated by assert_internal_role; service_role is the only grantee.
  const serviceClient = createServiceClient();
  let recorded = false;
  try {
    const { data, error } = await serviceClient.rpc("record_email_event", {
      p_svix_id: svixId,
      p_email_id: emailId,
      p_event_type: mappedType,
      p_occurred_at: occurredAt,
      // Double cast: `event` is a JSON.parse result (genuinely Json-shaped) but
      // typed structurally above for field access; TS cannot narrow a structural
      // object to the recursive Json union directly.
      p_payload: event as unknown as Json,
    });
    if (error) {
      // The record itself IS the critical work and it failed. Returning 500 lets
      // Resend retry (the dedup gate makes the retry safe). Log without the
      // payload to avoid persisting recipient PII in function logs.
      console.error(
        `[resend-webhook] record_email_event failed: code=${error.code} ` +
          `type=${mappedType} svixId=${svixId}`,
      );
      return envelopeError("DB_001", "Failed to record event", 500, { origin });
    }
    recorded = data === true; // false = duplicate already processed (idempotent)
  } catch (err) {
    console.error(
      `[resend-webhook] Unexpected error recording event: type=${mappedType} ` +
        `svixId=${svixId}: ${err instanceof Error ? err.message : "unknown"}`,
    );
    return envelopeError("DB_001", "Failed to record event", 500, { origin });
  }

  // ── 7. Response-first ───────────────────────────────────────────────────────
  // Recording is fast and IS the critical path, so we return 200 right after it.
  // Any HEAVIER non-critical follow-up (e.g. updating a derived dashboard cache,
  // firing an internal analytics event) would go here wrapped in
  // EdgeRuntime.waitUntil(...) so the 200 is not delayed and Resend does not
  // time out and retry. We have none today; the dedup gate keeps adding some
  // later safe. A duplicate still returns 200 (idempotent ack).
  return envelopeOk({ recorded }, { origin });
}

// The Edge Runtime expects a top-level Deno.serve at module load. The guard lets
// the test import `handler` without binding a socket (which would keep the test
// process alive). RESEND_WEBHOOK_TEST is set only by test.ts; it is never set in
// local `supabase functions serve` or production, so serving is unchanged.
if (!Deno.env.get("RESEND_WEBHOOK_TEST")) {
  Deno.serve(handler);
}
