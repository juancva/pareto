import { readWithBodyCap } from "../_shared/body-cap.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError, trackOncePerMinute } from "../_shared/track-error.ts";

const SOURCE = "redeem-sign-up-code";
const MAX_BODY_BYTES = 2_000;
const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

function parseAttempt(raw: string): { email: string; code: string } | null {
  try {
    const body: unknown = JSON.parse(raw);
    if (!isRecord(body)) return null;
    const { email, code } = body;
    if (typeof email !== "string" || typeof code !== "string") return null;
    return /^[^\s\p{Cc}]+$/u.test(email) && /^\d{6}$/.test(code) ? { email, code } : null;
  } catch {
    return null;
  }
}

export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  const capped = await readWithBodyCap(req, MAX_BODY_BYTES);
  const attempt = capped.ok ? parseAttempt(capped.raw) : null;
  if (!attempt) return envelopeError("invalid_body", "Invalid request body", 400, { origin });

  const { data, error } = await admin
    .rpc("redeem_sign_up_code", { p_email: attempt.email, p_code: attempt.code })
    .single();
  if (error) {
    trackOncePerMinute(SOURCE, trackError, "redeem_sign_up_code RPC failed", {
      error: error.message,
      code: error.code,
    });
    return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
  }
  return envelopeOk({ status: data.status, token_hash: data.token_hash }, { origin });
}

if (!Deno.env.get("REDEEM_SIGN_UP_CODE_TEST")) {
  Deno.serve(handler);
}
