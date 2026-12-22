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

const RATE_LIMIT_CONFIG = { maxRequests: 60, windowSeconds: 60 };

const MAX_BODY_BYTES = 64_000;

const REPLAY_WINDOW_SECONDS = 300;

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

// WHY: compare every byte, because an early return leaks the signature through timing.
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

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

  const entries = svixSignatureHeader
    .split(" ")
    .map((s) => s.trim())
    .filter(Boolean);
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

export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return envelopeError("VAL_001", "Method not allowed", 405, { origin });
  }

  // WHY: rate limit before the HMAC, or attackers get unlimited signature guesses.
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

  // WHY: the signature covers the raw bytes, so verify before parsing JSON.
  const cap = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!cap.ok) {
    return envelopeError("VAL_005", "Payload too large", 413, { origin });
  }
  const rawBody = cap.raw;

  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  if (!secret) {
    console.error(
      "[resend-webhook] RESEND_WEBHOOK_SECRET is not set. Refusing to process " +
        "an unverifiable webhook. Set it via `supabase secrets set`.",
    );
    return envelopeError("CONFIG_001", "Webhook secret not configured", 500, { origin });
  }

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return envelopeError("AUTH_002", "Missing Svix signature headers", 401, { origin });
  }

  const tsSeconds = Number(svixTimestamp);
  if (!Number.isFinite(tsSeconds)) {
    return envelopeError("AUTH_002", "Invalid Svix timestamp", 401, { origin });
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > REPLAY_WINDOW_SECONDS) {
    return envelopeError("AUTH_002", "Webhook timestamp outside tolerance", 401, { origin });
  }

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

  let event: { type?: unknown; data?: { email_id?: unknown }; created_at?: unknown };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400, { origin });
  }

  const eventType = typeof event.type === "string" ? event.type : null;
  const emailId =
    event.data && typeof event.data.email_id === "string" ? event.data.email_id : null;

  // WHY: answer 200 to unknown events, or Resend retries them forever.
  const mappedType = eventType ? EVENT_TYPE_MAP[eventType] : undefined;
  if (!mappedType || !emailId) {
    console.warn(
      `[resend-webhook] Ignoring event: type=${eventType ?? "<none>"} ` +
        `hasEmailId=${emailId !== null} svixId=${svixId}`,
    );
    return envelopeOk({ recorded: false, ignored: true }, { origin });
  }

  const occurredAt =
    typeof event.created_at === "string"
      ? event.created_at
      : new Date(tsSeconds * 1000).toISOString();

  const serviceClient = createServiceClient();
  let recorded = false;
  try {
    const { data, error } = await serviceClient.rpc("record_email_event", {
      p_svix_id: svixId,
      p_email_id: emailId,
      p_event_type: mappedType,
      p_occurred_at: occurredAt,
      p_payload: event as unknown as Json,
    });
    if (error) {
      console.error(
        `[resend-webhook] record_email_event failed: code=${error.code} ` +
          `type=${mappedType} svixId=${svixId}`,
      );
      return envelopeError("DB_001", "Failed to record event", 500, { origin });
    }
    recorded = data === true;
  } catch (err) {
    console.error(
      `[resend-webhook] Unexpected error recording event: type=${mappedType} ` +
        `svixId=${svixId}: ${err instanceof Error ? err.message : "unknown"}`,
    );
    return envelopeError("DB_001", "Failed to record event", 500, { origin });
  }

  return envelopeOk({ recorded }, { origin });
}

if (!Deno.env.get("RESEND_WEBHOOK_TEST")) {
  Deno.serve(handler);
}
