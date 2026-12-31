import { allowBrowsers } from "../_shared/cors.ts";
import { endpoint, readObject } from "../_shared/endpoint.ts";
import { envelopeError, envelopeOk, envelopeUnexpected } from "../_shared/envelope.ts";
import { trackOncePerMinute } from "../_shared/track-error.ts";

const SOURCE = "redeem-sign-up-code";
const MAX_BODY_BYTES = 2_000;

async function readAttempt(req: Request): Promise<{ email: string; code: string } | null> {
  const body = await readObject(req, MAX_BODY_BYTES);
  if (body instanceof Response) return null;
  const { email, code } = body;
  if (typeof email !== "string" || typeof code !== "string") return null;
  return /^[^\s\p{Cc}]+$/u.test(email) && /^\d{6}$/.test(code) ? { email, code } : null;
}

export const handler = allowBrowsers(
  endpoint(SOURCE, async (req, { admin, trackError }) => {
    const attempt = await readAttempt(req);
    if (!attempt) return envelopeError("invalid_body", "Invalid request body", 400);

    const { data, error } = await admin
      .rpc("redeem_sign_up_code", { p_email: attempt.email, p_code: attempt.code })
      .single();
    if (error) {
      trackOncePerMinute(SOURCE, trackError, "redeem_sign_up_code RPC failed", {
        error: error.message,
        code: error.code,
      });
      return envelopeUnexpected();
    }
    return envelopeOk({ status: data.status, token_hash: data.token_hash });
  }),
);

if (!Deno.env.get("REDEEM_SIGN_UP_CODE_TEST")) {
  Deno.serve(handler);
}
