import { buildFrom } from "./build-from.ts";
import type { EmailKey } from "./emails/catalog.ts";
import { sendViaTransport, type TransportPayload } from "./send-email-transport.ts";

type EmailText = Pick<TransportPayload, "subject" | "html" | "text">;

interface InvitationToSend {
  email: string;
  code: string;
  compose: (link: string) => Promise<EmailText>;
}

export function prepareInvitationSender(template: Extract<EmailKey, `${string}_invitation`>) {
  const invitationUrl = new URL("/invitation", Deno.env.get("NEXT_PUBLIC_SITE_URL"));
  const from = buildFrom();
  return async ({ email, code, compose }: InvitationToSend) => {
    const acceptUrl = new URL(invitationUrl);
    acceptUrl.searchParams.set("token", code);
    const { subject, html, text } = await compose(acceptUrl.href);
    return await sendViaTransport({ to: email, subject, html, text, from, template });
  };
}
