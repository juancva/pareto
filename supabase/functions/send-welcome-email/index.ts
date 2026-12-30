import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { buildFrom } from "../_shared/build-from.ts";
import { brand } from "../_shared/brand.ts";
import { emailBrand } from "../_shared/email-brand.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

import WelcomeEmail, { welcomeSubject } from "./welcome.tsx";

const SOURCE = "send-welcome-email";

async function isUnwanted({ userId, admin, trackError }: UserCall): Promise<boolean> {
  const [alreadySent, enabled] = await Promise.all([
    admin.rpc("has_welcome_email", { p_user_id: userId }),
    admin.rpc("get_notification_flag", { p_key: "email_welcome_enabled" }),
  ]);
  const error = alreadySent.error ?? enabled.error;
  if (error) {
    trackError("could not check whether to send, sending anyway", {
      user_id: userId,
      error: error.message,
    });
  }
  return alreadySent.data === true || enabled.data === false;
}

async function sendWelcome(userId: string, to: string) {
  const element = React.createElement(WelcomeEmail, {
    ...emailBrand(),
    dashboardUrl: Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "",
  });
  return await sendViaTransport({
    to,
    subject: welcomeSubject(brand.appName),
    html: await render(element),
    text: await render(element, { plainText: true }),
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

  const { data, error } = await sendWelcome(userId, confirmedEmail);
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
