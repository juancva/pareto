import { buildFrom } from "./build-from.ts";
import type { EmailKey } from "./emails/catalog.ts";
import { prepareEmail, type WrittenValues } from "./emails/compose.ts";
import { sendViaTransport } from "./send-email-transport.ts";
import type { UserCall } from "./user-endpoint.ts";

type InvitationKey = Extract<EmailKey, `${string}_invitation`>;

type InvitationToSend<K extends InvitationKey> = WrittenValues<K> &
  Record<"email" | "code", string>;

export async function prepareInvitationSender<K extends InvitationKey>(
  template: K,
  call: UserCall,
) {
  const invitationUrl = new URL("/invitation", Deno.env.get("NEXT_PUBLIC_SITE_URL"));
  const from = buildFrom();
  const fill = await prepareEmail(template, call);
  return async (invitation: InvitationToSend<K>) => {
    const acceptUrl = new URL(invitationUrl);
    acceptUrl.searchParams.set("token", invitation.code);
    const composed = await fill({ ...invitation, secret: acceptUrl.href });
    return await sendViaTransport({ to: invitation.email, ...composed, from, template });
  };
}
