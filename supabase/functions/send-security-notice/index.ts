import { buildFrom } from "../_shared/build-from.ts";
import { composeEmail } from "../_shared/emails/compose.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { parseObject } from "../_shared/parse-object.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { createServiceClient, hasSecretKey } from "../_shared/supabase-client.ts";
import { makeTrackError, trackOncePerMinute } from "../_shared/track-error.ts";

const SOURCE = "send-security-notice";
const EMAIL_NOTICES = ["password_paused"] as const;
const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

type EmailNotice = (typeof EMAIL_NOTICES)[number];

const failUnexpectedly = () => envelopeError("unexpected", "An unexpected error occurred.", 500);

async function sendNotice(notice: EmailNotice, authUserId: string): Promise<Response> {
  const { data, error } = await admin.rpc("get_security_notice_recipient", {
    p_auth_user_id: authUserId,
  });
  if (error) {
    trackError("could not read who receives a security notice", {
      notice,
      auth_user_id: authUserId,
      error: error.message,
    });
    return failUnexpectedly();
  }
  const [recipient] = data;
  if (!recipient) return envelopeOk({ sent: false });

  const { subject, html, text } = await composeEmail(notice, {}, { admin, trackError });
  const sent = await sendViaTransport({
    to: recipient.email,
    subject,
    html,
    text,
    from: buildFrom(),
    template: notice,
    userId: recipient.user_id,
  });
  if (sent.error) {
    trackError("a security notice was not sent", {
      notice,
      user_id: recipient.user_id,
      code: sent.error.code,
    });
    return envelopeError("send_failed", sent.error.message, 502);
  }
  return envelopeOk({ sent: true });
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return envelopeError("method_not_allowed", "Method not allowed", 405);
  }
  if (!hasSecretKey(req)) {
    if (req.headers.has("apikey")) {
      trackOncePerMinute(
        `${SOURCE}:unauthorized`,
        trackError,
        "a call with a wrong key was refused: if the database sent it, check secret_key in the Vault",
        {},
      );
    }
    return envelopeError("unauthorized", "Unauthorized", 401);
  }

  let request: Record<string, unknown> = {};
  try {
    request = parseObject(await req.text()) ?? {};
    const { notice, alert: failure, auth_user_id: authUserId } = request;
    if (failure === "password_pause_failed") {
      trackError("a part of the password pause failed, and the System Log says which", {
        auth_user_id: String(authUserId),
      });
      return envelopeOk({ alerted: true });
    }
    const emailNotice = EMAIL_NOTICES.find((known) => known === notice);
    if (!emailNotice || typeof authUserId !== "string") {
      trackError("a security notice was requested with a wrong body", { notice: String(notice) });
      return envelopeError("invalid_body", "Unknown notice or missing Login.", 400);
    }
    return await sendNotice(emailNotice, authUserId);
  } catch (err) {
    trackError("a security notice was not sent", {
      notice: String(request.notice),
      auth_user_id: String(request.auth_user_id),
      error: err instanceof Error ? err.message : String(err),
    });
    return failUnexpectedly();
  }
}

if (!Deno.env.get("SEND_SECURITY_NOTICE_TEST")) {
  Deno.serve(handler);
}
