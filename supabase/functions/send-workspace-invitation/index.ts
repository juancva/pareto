import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isRecord } from "../_shared/is-record.ts";
import { prepareInvitationSender } from "../_shared/send-invitation.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const SOURCE = "send-workspace-invitation";

const STATUS_OF_REFUSAL = { INV03: 409, INV04: 429, INV05: 429 };

type Invitation = Record<"id" | "email" | "code" | "workspace_name", string>;

function isInvitation(data: unknown): data is Invitation {
  if (!isRecord(data)) return false;
  return [data.id, data.email, data.code, data.workspace_name].every(
    (field) => typeof field === "string",
  );
}

async function findWorkspace(
  { supabase, refuse }: UserCall,
  publicId: string,
): Promise<string | Response> {
  const { data, error } = await supabase.rpc("find_my_workspace", { p_public_id: publicId });
  if (error) return refuse(error, "the workspace could not be looked up");
  if (isRecord(data) && typeof data.id === "string") return data.id;
  return envelopeError("42501", "Access denied", 403);
}

async function invite(call: UserCall): Promise<Response> {
  const { confirmedEmail, body, supabase, refuse } = call;
  const { workspace_id, email, workspace_role } = body;
  if (
    typeof workspace_id !== "string" ||
    typeof email !== "string" ||
    typeof workspace_role !== "string"
  ) {
    return envelopeError("22023", "workspace_id, email and workspace_role are required.", 400);
  }
  if (!confirmedEmail) {
    return envelopeError(
      "no_confirmed_email",
      "Confirm your email address before you invite.",
      400,
    );
  }

  const workspaceId = await findWorkspace(call, workspace_id);
  if (workspaceId instanceof Response) return workspaceId;

  const send = await prepareInvitationSender("workspace_invitation", call);
  const { data, error } = await supabase.rpc("invite_to_workspace", {
    p_workspace_id: workspaceId,
    p_email: email,
    p_workspace_role: workspace_role,
  });
  if (error) return refuse(error, "the invitation was not created", STATUS_OF_REFUSAL);

  if (!isInvitation(data)) throw new Error("invite_to_workspace answered without an invitation");

  const failure = await send({
    email: data.email,
    code: data.code,
    workspace_name: data.workspace_name,
    inviter_email: confirmedEmail,
  });
  return failure ?? envelopeOk({ id: data.id, workspace_id });
}

export const handler = userEndpoint(SOURCE, invite);

if (import.meta.main) Deno.serve(handler);
