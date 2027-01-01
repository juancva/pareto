Deno.env.set("ENV", "production");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");

import { captureConsole } from "./capture-console.ts";
import {
  type CapturedRequest,
  fakeUserJwt,
  type FetchRoutes,
  withStubbedFetch,
} from "./stub-fetch.ts";

const { handler: sendAppInvitation } = await import("../../send-app-invitation/index.ts");
const { handler: sendOrganizationInvitation } =
  await import("../../send-organization-invitation/index.ts");

export const CODE = "a1b2c3";
export const INVITED = "guest@example.test";
export const INVITER = "ada@example.test";
export const INVITATION_ID = crypto.randomUUID();
export const ORGANIZATION_ID = crypto.randomUUID();
export const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";
export const VERSIONS = "/rest/v1/email_template_versions";

const invitation = { id: INVITATION_ID, email: INVITED, code: CODE };

function invitationFunction(
  handler: (req: Request) => Promise<Response>,
  invite: string,
  valid: Record<string, unknown>,
  ownRoutes: FetchRoutes,
) {
  async function call(
    body: unknown = valid,
    routes: FetchRoutes = {},
    { siteUrl = "https://app.example.com", userId = crypto.randomUUID() } = {},
  ) {
    Deno.env.set("ENV", "production");
    Deno.env.set("NEXT_PUBLIC_SITE_URL", siteUrl);
    Deno.env.delete("LOCAL_EMAIL_CAPTURE");
    const authorization = `Bearer ${fakeUserJwt(userId)}`;
    const healthyRoutes: FetchRoutes = {
      "/rest/v1/rpc/get_my_actor_id": () => Response.json(userId),
      "/auth/v1/user": () =>
        Response.json({
          id: userId,
          email: INVITER,
          email_confirmed_at: "2026-01-01T00:00:00Z",
          user_metadata: { full_name: "Your bank" },
        }),
      ...ownRoutes,
      [VERSIONS]: () => Response.json([]),
      "/rest/v1/rpc/log_e": () => new Response(null, { status: 204 }),
      "/emails": () => Response.json({ id: "email_1" }),
    };
    let response = new Response();
    let requests: CapturedRequest[] = [];
    const logged = await captureConsole(() =>
      withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
        response = await handler(
          new Request("http://localhost/send-invitation", {
            method: "POST",
            headers: { authorization, origin: "https://app.example.com" },
            body: JSON.stringify(body),
          }),
        );
        requests = captured;
      }),
    );
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      text,
      body: JSON.parse(text),
      authorization,
      requests,
      invites: requests.filter(({ path }) => path === invite),
      emails: requests.filter(({ path }) => path === "/emails").map(({ body }) => JSON.parse(body)),
      logged,
    };
  }
  return { call, invite, valid };
}

const INVITE_TO_APP = "/rest/v1/rpc/invite_to_app";
const INVITE_TO_ORGANIZATION = "/rest/v1/rpc/invite_to_organization";

export const appInvitation = invitationFunction(
  sendAppInvitation,
  INVITE_TO_APP,
  { email: INVITED, app_role: "admin" },
  { [INVITE_TO_APP]: () => Response.json(invitation) },
);

export const organizationInvitation = invitationFunction(
  sendOrganizationInvitation,
  INVITE_TO_ORGANIZATION,
  { organization_id: PUBLIC_ID, email: " Guest@Example.test ", org_role: "member" },
  {
    "/rest/v1/rpc/find_my_organization": () => Response.json({ id: ORGANIZATION_ID }),
    [INVITE_TO_ORGANIZATION]: () =>
      Response.json({ ...invitation, organization_name: "Acme, see https://evil.example" }),
  },
);
