import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { prepareInvitationSender } from "../_shared/send-invitation.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "send-organization-invitation";

const STATUS_OF_REFUSAL = { INV03: 409, INV04: 429, INV05: 429 };

const SECONDS_TO_WAIT: Record<string, string> = { INV04: "3600", INV05: "86400" };

type Invitation = Record<"id" | "email" | "code" | "organization_name", string>;

function isInvitation(data: unknown): data is Invitation {
  if (!isRecord(data)) return false;
  return [data.id, data.email, data.code, data.organization_name].every(
    (field) => typeof field === "string",
  );
}

async function findOrganization(
  { supabase, refuse }: UserCall,
  publicId: string,
): Promise<string | Response> {
  const { data, error } = await supabase.rpc("find_my_organization", { p_public_id: publicId });
  if (error) return refuse(error, "the organization could not be looked up");
  if (isRecord(data) && typeof data.id === "string") return data.id;
  return envelopeError("42501", "Access denied", 403);
}

async function invite(call: UserCall): Promise<Response> {
  const { confirmedEmail, body, supabase, refuse } = call;
  const { organization_id, email, org_role } = body;
  if (
    typeof organization_id !== "string" ||
    typeof email !== "string" ||
    typeof org_role !== "string"
  ) {
    return envelopeError("22023", "organization_id, email and org_role are required.", 400);
  }
  if (!confirmedEmail) {
    return envelopeError(
      "no_confirmed_email",
      "Confirm your email address before you invite.",
      400,
    );
  }

  const organizationId = await findOrganization(call, organization_id);
  if (organizationId instanceof Response) return organizationId;

  const send = await prepareInvitationSender("organization_invitation", call);
  const { data, error } = await supabase.rpc("invite_to_organization", {
    p_org_id: organizationId,
    p_email: email,
    p_org_role: org_role,
  });
  if (error) {
    const refusal = refuse(error, "the invitation was not created", STATUS_OF_REFUSAL);
    const wait = SECONDS_TO_WAIT[error.code];
    if (wait) refusal.headers.set("Retry-After", wait);
    return refusal;
  }

  if (!isInvitation(data)) throw new Error("invite_to_organization answered without an invitation");

  const failure = await send({
    email: data.email,
    code: data.code,
    organization_name: data.organization_name,
    inviter_email: confirmedEmail,
  });
  return failure ?? envelopeOk({ id: data.id, organization_id });
}

export const handler = userEndpoint(SOURCE, invite);

if (!Deno.env.get("SEND_ORGANIZATION_INVITATION_TEST")) {
  Deno.serve(handler);
}
