import { buildFrom } from "../_shared/build-from.ts";
import { brand } from "../_shared/brand.ts";
import { EMAIL_CATALOG } from "../_shared/emails/catalog.ts";
import { composeEmail } from "../_shared/emails/compose.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "send-welcome-email";

async function isUnwanted({ userId, admin, trackError }: UserCall): Promise<boolean> {
  const [alreadySent, enabled] = await Promise.all([
    admin.rpc("has_welcome_email", { p_user_id: userId }),
    admin.rpc("get_notification_flag", { p_key: EMAIL_CATALOG.welcome.send_setting }),
  ]);
  if (alreadySent.error) {
    trackError("could not check whether Welcome was sent, sending it anyway", {
      user_id: userId,
      error: alreadySent.error.message,
    });
  }
  if (enabled.error) {
    trackError("could not read the switch of Welcome, not sending it", {
      user_id: userId,
      error: enabled.error.message,
    });
  }
  return alreadySent.data === true || enabled.data !== true;
}

async function sendWelcome({ userId, admin, trackError }: UserCall, to: string) {
  const { subject, html, text } = await composeEmail("welcome", {}, { admin, trackError });
  return await sendViaTransport({
    to,
    subject,
    html,
    text,
    from: buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? ""),
    template: "welcome",
    userId,
    idempotencyKey: `welcome-email/${userId}`,
  });
}

async function welcome(call: UserCall): Promise<Response> {
  const { userId, confirmedEmail, trackError, ok, fail } = call;
  if (!confirmedEmail) {
    return fail("no_confirmed_email", "The user has no confirmed email address.", 400);
  }
  if (await isUnwanted(call)) return ok({ sent: false });

  const { data, error } = await sendWelcome(call, confirmedEmail);
  if (error) {
    trackError("the welcome email was not sent", { user_id: userId, code: error.code });
    return fail("send_failed", error.message, 502);
  }
  return ok({ sent: data !== null });
}

export const handler = userEndpoint(SOURCE, welcome, { maxRequestsPerMinute: 5 });

if (!Deno.env.get("SEND_WELCOME_EMAIL_TEST")) {
  Deno.serve(handler);
}
