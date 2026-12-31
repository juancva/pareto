import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { isUuid } from "../_shared/is-uuid.ts";
import { prepareInvitationSender } from "../_shared/send-invitation.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "send-app-invitation";

const MAX_INVITATIONS_PER_MINUTE = 100;

const STATUS_OF_REFUSAL = {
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

const isOptionalText = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === "string";

async function invite(call: UserCall): Promise<Response> {
  const { confirmedEmail, body, supabase, refuse } = call;
  const { email, app_role, first_name, last_name, replaces } = body;
  if (
    typeof email !== "string" ||
    typeof app_role !== "string" ||
    !isOptionalText(first_name) ||
    !isOptionalText(last_name) ||
    (replaces !== undefined && !isUuid(replaces))
  ) {
    return envelopeError(
      "22023",
      "email and app_role are required, the names are text, and replaces is the id of an invitation.",
      400,
    );
  }
  if (!confirmedEmail) {
    return envelopeError(
      "no_confirmed_email",
      "Confirm your email address before you invite.",
      400,
    );
  }

  const send = await prepareInvitationSender("app_invitation", call);
  const { data, error } = await supabase.rpc("invite_to_app", {
    p_email: email,
    p_app_role: app_role,
    p_first_name: first_name,
    p_last_name: last_name,
    p_replaces: replaces,
  });
  if (error) return refuse(error, "the invitation was not created", STATUS_OF_REFUSAL);
  if (!isInvitation(data)) throw new Error("invite_to_app answered without an invitation");

  const { id, email: invitedEmail, code } = data;
  const failure = await send({ email: invitedEmail, code, inviter_email: confirmedEmail });
  return failure ?? envelopeOk({ id });
}

export const handler = userEndpoint(SOURCE, invite, {
  maxRequestsPerMinute: MAX_INVITATIONS_PER_MINUTE,
});

if (!Deno.env.get("SEND_APP_INVITATION_TEST")) {
  Deno.serve(handler);
}
