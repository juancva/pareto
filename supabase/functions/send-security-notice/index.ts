import { type DatabaseCall, databaseEndpoint } from "../_shared/database-endpoint.ts";
import { composeEmail } from "../_shared/emails/compose.ts";
import { envelopeError, envelopeOk, envelopeUnexpected } from "../_shared/envelope.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";

const EMAIL_NOTICES = ["password_paused"] as const;

type EmailNotice = (typeof EMAIL_NOTICES)[number];

const ALERTS = new Map<unknown, string>([
  ["password_pause_failed", "a part of the password pause failed, and the System Log says which"],
  [
    "background_work_failed",
    "a scheduled job or a call to an Edge Function failed, and the System Log says which",
  ],
]);

async function sendNotice(
  { admin, trackError, errorContext }: DatabaseCall,
  notice: EmailNotice,
  authUserId: string,
): Promise<Response> {
  const { data, error } = await admin.rpc("get_security_notice_recipient", {
    p_auth_user_id: authUserId,
  });
  if (error) {
    trackError("could not read who receives a security notice", {
      ...errorContext,
      error: error.message,
    });
    return envelopeUnexpected();
  }
  const [recipient] = data;
  if (!recipient) return envelopeOk({ sent: false });

  const sent = await sendViaTransport({
    to: recipient.email,
    ...(await composeEmail(notice, {}, { admin, trackError })),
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

async function answer(call: DatabaseCall): Promise<Response> {
  const { body, trackError, errorContext } = call;
  const { notice, alert, auth_user_id: authUserId } = body;
  errorContext.notice = String(notice);
  errorContext.auth_user_id = String(authUserId);

  const failure = ALERTS.get(alert);
  if (failure) {
    trackError(failure, { auth_user_id: authUserId ? String(authUserId) : undefined });
    return envelopeOk({ alerted: true });
  }
  const emailNotice = EMAIL_NOTICES.find((known) => known === notice);
  if (!emailNotice || typeof authUserId !== "string") {
    trackError("a security notice was requested with a wrong body", { notice: String(notice) });
    return envelopeError("invalid_body", "Unknown notice or missing Login.", 400);
  }
  return await sendNotice(call, emailNotice, authUserId);
}

export const handler = databaseEndpoint("send-security-notice", answer);

if (!Deno.env.get("SEND_SECURITY_NOTICE_TEST")) {
  Deno.serve(handler);
}
