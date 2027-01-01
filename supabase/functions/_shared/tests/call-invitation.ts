Deno.env.set("ENV", "production");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "./capture-console.ts";
import {
  type CapturedRequest,
  fakeUserJwt,
  type FetchRoutes,
  withStubbedFetch,
} from "./stub-fetch.ts";

export const CODE = "a1b2c3";
export const INVITED = "guest@example.test";
export const INVITER = "ada@example.test";
export const VERSIONS = "/rest/v1/email_template_versions";

export const INVITATION = { id: crypto.randomUUID(), email: INVITED, code: CODE };

export function invitationFunction(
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

export function testWhatEveryInvitationDoes({
  call,
  invite,
  valid,
}: ReturnType<typeof invitationFunction>) {
  Deno.test("another failure of the database is reported without its message", async () => {
    const { status, text, emails, logged } = await call(valid, {
      [invite]: () => Response.json({ code: "XX000", message: "secret detail" }, { status: 500 }),
    });
    assertEquals(status, 500);
    assertEquals(text.includes("secret detail"), false);
    assertEquals(emails, []);
    assertStringIncludes(logged, "the invitation was not created");
  });

  Deno.test("reports an email that did not go out", async () => {
    const { status, body, logged } = await call(valid, {
      "/emails": () => Response.json({ message: "down" }, { status: 500 }),
    });
    assertEquals([status, body.error.code], [502, "send_failed"]);
    assertStringIncludes(logged, "the invitation email was not sent");
    assertEquals(logged.includes(CODE), false);
  });

  Deno.test("invites nobody when the email cannot be prepared", async () => {
    const { status, invites } = await call(valid, {}, { siteUrl: "not an address" });
    assertEquals([status, invites], [500, []]);
  });

  Deno.test("invites nobody when no email can be sent", async () => {
    Deno.env.set("RESEND_FROM_EMAIL", "nobody");
    try {
      const { status, invites } = await call();
      assertEquals([status, invites], [500, []]);
    } finally {
      Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
    }
  });
}
