import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { buildFrom } from "../_shared/build-from.ts";
import { getBrand } from "../_shared/get-brand.ts";
import { isRecord } from "../_shared/is-record.ts";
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

async function prepareEmail() {
  const { dashboardUrl, ...brand } = await getBrand();
  return {
    brand,
    invitationUrl: new URL("/invitation", dashboardUrl),
    from: buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? ""),
  };
}

type PreparedEmail = Awaited<ReturnType<typeof prepareEmail>>;

async function sendInvitation(
  { brand, invitationUrl, from }: PreparedEmail,
  { email, code, organization_name }: Invitation,
  invitedBy: string,
) {
  const acceptUrl = new URL(invitationUrl);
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
    from,
    template: "organization_invitation",
  });
}

async function findOrganization({ supabase }: UserCall, publicId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("find_my_organization", { p_public_id: publicId });
  if (error) throw new Error(`the organization could not be looked up: ${error.code}`);
  return isRecord(data) && typeof data.id === "string" ? data.id : null;
}

async function invite(call: UserCall): Promise<Response> {
  const { userId, confirmedEmail, body, supabase, trackError, ok, fail, failUnexpectedly } = call;
  const { organization_id, email, org_role } = body;
  if (
    typeof organization_id !== "string" ||
    typeof email !== "string" ||
    typeof org_role !== "string"
  ) {
    return fail("22023", "organization_id, email and org_role are required.", 400);
  }
  if (!confirmedEmail) {
    return fail("no_confirmed_email", "Confirm your email address before you invite.", 400);
  }

  const organizationId = await findOrganization(call, organization_id);
  if (!organizationId) return fail("42501", "Access denied", 403);

  const prepared = await prepareEmail();
  const { data, error } = await supabase.rpc("invite_to_organization", {
    p_org_id: organizationId,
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

  const sent = await sendInvitation(prepared, data, confirmedEmail);
  if (sent.error) {
    trackError("the invitation email was not sent", { user_id: userId, code: sent.error.code });
    return fail("send_failed", sent.error.message, 502);
  }
  return ok({ id: data.id, organization_id });
}

export const handler = userEndpoint(SOURCE, invite);

if (!Deno.env.get("SEND_ORGANIZATION_INVITATION_TEST")) {
  Deno.serve(handler);
}
