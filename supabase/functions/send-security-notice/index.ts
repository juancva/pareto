import { type DatabaseCall, databaseEndpoint } from "../_shared/database-endpoint.ts";
import { composeEmail } from "../_shared/emails/compose.ts";
import { envelopeError, envelopeOk, envelopeUnexpected } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { requireAlert } from "../_shared/log-error.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";

const EMAIL_NOTICES = ["password_paused"] as const;

type EmailNotice = (typeof EMAIL_NOTICES)[number];

type Failure = Record<"source" | "message" | "cause", string>;

function isFailure(value: unknown): value is Failure {
  return (
    isRecord(value) &&
    [value.source, value.message, value.cause].every((text) => typeof text === "string")
  );
}

async function sendNotice(
  { admin, logError, errorContext }: DatabaseCall,
  notice: EmailNotice,
  authUserId: string,
): Promise<Response> {
  const { data, error } = await admin.rpc("get_security_notice_recipient", {
    p_auth_user_id: authUserId,
  });
  if (error) {
    logError("could not read who receives a security notice", {
      ...errorContext,
      error: error.message,
    });
    return envelopeUnexpected();
  }
  const [recipient] = data;
  if (!recipient) return envelopeOk({ sent: false });

  const sent = await sendViaTransport({
    to: recipient.email,
    ...(await composeEmail(notice, {}, { admin, logError })),
    template: notice,
  });
  if (sent.error) {
    logError("a security notice was not sent", {
      notice,
      user_id: recipient.user_id,
      code: sent.error.code,
    });
    return envelopeError("send_failed", sent.error.message, 502);
  }
  return envelopeOk({ sent: true });
}

async function answer(call: DatabaseCall): Promise<Response> {
  const { body, logError, errorContext } = call;
  const { notice, failure, auth_user_id: authUserId } = body;
  errorContext.notice = String(notice);
  errorContext.auth_user_id = String(authUserId);

  if (isFailure(failure)) {
    const { source, message, cause } = failure;
    await requireAlert(source, message, { cause });
    return envelopeOk({ alerted: true });
  }
  const emailNotice = EMAIL_NOTICES.find((known) => known === notice);
  if (!emailNotice || typeof authUserId !== "string") {
    logError("the database sent neither a known notice nor a failure", { notice: String(notice) });
    return envelopeError(
      "invalid_body",
      "Unknown notice, missing Login or incomplete failure.",
      400,
    );
  }
  return await sendNotice(call, emailNotice, authUserId);
}

export const handler = databaseEndpoint("send-security-notice", answer);

if (import.meta.main) Deno.serve(handler);
