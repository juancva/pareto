import { prepareEmail } from "../_shared/emails/compose.ts";
import { isRecord } from "../_shared/is-record.ts";
import { prepareInvitationSender } from "../_shared/send-invitation.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "send-app-invitation";

const MAX_INVITATIONS_PER_MINUTE = 100;

const STATUS_OF_REFUSAL: Record<string, number> = {
  "22023": 400,
  "28000": 401,
  "42501": 403,
  INV06: 409,
  INV07: 409,
  INV08: 429,
  INV09: 429,
  INV10: 409,
};

type Invitation = Record<"id" | "email" | "code", string>;

function isInvitation(data: unknown): data is Invitation {
  if (!isRecord(data)) return false;
  return [data.id, data.email, data.code].every((field) => typeof field === "string");
}

async function invite(call: UserCall): Promise<Response> {
  const { userId, confirmedEmail, body, supabase, trackError, ok, fail, failUnexpectedly } = call;
  const { email, app_role, send_again = false } = body;
  if (
    typeof email !== "string" ||
    typeof app_role !== "string" ||
    typeof send_again !== "boolean"
  ) {
    return fail("22023", "email and app_role are required, and send_again is a boolean.", 400);
  }
  if (!confirmedEmail) {
    return fail("no_confirmed_email", "Confirm your email address before you invite.", 400);
  }

  const send = prepareInvitationSender("app_invitation");
  const fill = await prepareEmail("app_invitation", call);
  const issue = send_again ? "resend_app_invitation" : "invite_to_app";
  const { data, error } = await supabase.rpc(issue, {
    p_email: email,
    p_app_role: app_role,
  });
  if (error) {
    const status = STATUS_OF_REFUSAL[error.code];
    if (!status) {
      trackError("the invitation was not created", { user_id: userId, code: error.code });
      return failUnexpectedly();
    }
    const refusal = fail(error.code, error.message, status);
    if (status === 429) refusal.headers.set("Retry-After", error.details);
    return refusal;
  }

  if (!isInvitation(data)) throw new Error(`${issue} answered without an invitation`);

  const sent = await send({
    email: data.email,
    code: data.code,
    compose: (secret) => fill({ secret, inviter_email: confirmedEmail }),
  });
  if (sent.error) {
    trackError("the invitation email was not sent", { user_id: userId, code: sent.error.code });
    return fail("app_invitation_not_sent", sent.error.message, 502);
  }
  return ok({ id: data.id });
}

export const handler = userEndpoint(SOURCE, invite, {
  maxRequestsPerMinute: MAX_INVITATIONS_PER_MINUTE,
});

if (!Deno.env.get("SEND_APP_INVITATION_TEST")) {
  Deno.serve(handler);
}
