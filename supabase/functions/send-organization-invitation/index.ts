import {
  formatPublicId,
  parsePublicId,
  type PublicIdSelector,
  type PublicResource,
  toPublicIdOutput,
} from "../_shared/public-id.ts";
import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { buildFrom } from "../_shared/build-from.ts";
import { getBrand } from "../_shared/get-brand.ts";
import { isRecord } from "../_shared/is-record.ts";
import { loadPublicSettings, type PublicSetting } from "../_shared/public-settings.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

import InvitationEmail, { invitationSubject } from "./invitation.tsx";

const SOURCE = "send-organization-invitation";

const STATUS_OF_REFUSAL: Record<string, number> = {
  "22023": 400,
  "28000": 401,
  "42501": 403,
  INV03: 409,
  INV04: 429,
  INV05: 429,
};

const SECONDS_TO_WAIT: Record<string, string> = { INV04: "3600", INV05: "86400" };

type Invitation = Record<"id" | "email" | "code" | "organization_name", string>;

function isInvitation(data: unknown): data is Invitation {
  if (!isRecord(data)) return false;
  return [data.id, data.email, data.code, data.organization_name].every(
    (field) => typeof field === "string",
  );
}

async function sendInvitation(
  { email, code, organization_name }: Invitation,
  invitedBy: string,
  settings: PublicSetting[],
) {
  const { dashboardUrl, ...brand } = await getBrand(settings);
  const acceptUrl = new URL("/invitation", dashboardUrl);
  acceptUrl.searchParams.set("token", code);
  const element = React.createElement(InvitationEmail, {
    ...brand,
    supportEmail: brand.supportEmail || undefined,
    organizationName: organization_name,
    invitedBy,
    acceptUrl: acceptUrl.href,
  });
  return await sendViaTransport({
    to: email,
    subject: invitationSubject(brand.appName),
    html: await render(element),
    text: await render(element, { plainText: true }),
    from: buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? ""),
    template: "organization_invitation",
  });
}

async function findOrganization(
  { supabase }: UserCall,
  selector: PublicIdSelector,
): Promise<PublicResource | null> {
  const { data, error } = await supabase.rpc(
    "find_my_organization",
    "id" in selector ? { p_id: selector.id } : { p_public_id: selector.publicId },
  );
  if (error) throw new Error(`the organization could not be looked up: ${error.code}`);
  if (!isRecord(data) || typeof data.id !== "string") return null;
  return { id: data.id, publicId: typeof data.public_id === "string" ? data.public_id : null };
}

async function invite(call: UserCall): Promise<Response> {
  const { userId, confirmedEmail, body, supabase, trackError, ok, fail, failUnexpectedly } = call;
  const { email, org_role } = body;
  const selector = parsePublicId("org", body.organization_id);
  if (!selector || typeof email !== "string" || typeof org_role !== "string") {
    return fail("22023", "organization_id, email and org_role are required.", 400);
  }
  if (!confirmedEmail) {
    return fail("no_confirmed_email", "Confirm your email address before you invite.", 400);
  }

  const organization = await findOrganization(call, selector);
  if (!organization) return fail("42501", "Access denied", 403);

  const { data, error } = await supabase.rpc("invite_to_organization", {
    p_org_id: organization.id,
    p_email: email,
    p_org_role: org_role,
  });
  if (error) {
    const status = STATUS_OF_REFUSAL[error.code];
    if (status) {
      const refusal = fail(error.code, error.message, status);
      const wait = SECONDS_TO_WAIT[error.code];
      if (wait) refusal.headers.set("Retry-After", wait);
      return refusal;
    }
    trackError("the invitation was not created", { user_id: userId, code: error.code });
    return failUnexpectedly();
  }

  if (!isInvitation(data)) throw new Error("invite_to_organization answered without an invitation");

  const settings = await loadPublicSettings();
  const sent = await sendInvitation(data, confirmedEmail, settings);
  if (sent.error) {
    trackError("the invitation email was not sent", { user_id: userId, code: sent.error.code });
    return fail("send_failed", sent.error.message, 502);
  }
  const output = toPublicIdOutput(settings.find(({ key }) => key === "public_id_output")?.value);
  return ok({
    id: formatPublicId("invite", data, "prefixed_uuid"),
    organization_id: formatPublicId("org", organization, output),
  });
}

export const handler = userEndpoint(SOURCE, invite);

if (!Deno.env.get("SEND_ORGANIZATION_INVITATION_TEST")) {
  Deno.serve(handler);
}
