import { requireSenderAddress } from "./build-from.ts";
import type { EmailKey } from "./emails/catalog.ts";
import { prepareEmail, type WrittenValues } from "./emails/compose.ts";
import { sendViaTransport } from "./send-email-transport.ts";
import { envelopeError } from "./envelope.ts";
import type { UserCall } from "./user-endpoint.ts";

type InvitationKey = Extract<EmailKey, `${string}_invitation`>;

type InvitationToSend<K extends InvitationKey> = WrittenValues<K> &
  Record<"email" | "code", string>;

export async function prepareInvitationSender<K extends InvitationKey>(
  template: K,
  call: UserCall,
) {
  const invitationUrl = new URL("/invitation", Deno.env.get("NEXT_PUBLIC_SITE_URL"));
  requireSenderAddress();
  const fill = await prepareEmail(template, call);
  return async (invitation: InvitationToSend<K>): Promise<Response | null> => {
    const acceptUrl = new URL(invitationUrl);
    acceptUrl.searchParams.set("token", invitation.code);
    const composed = await fill({ ...invitation, secret: acceptUrl.href });
    const { error } = await sendViaTransport({
      to: invitation.email,
      ...composed,
      template,
    });
    if (!error) return null;
    call.trackError("the invitation email was not sent", {
      user_id: call.userId,
      code: error.code,
    });
    return envelopeError("send_failed", error.message, 502);
  };
}
