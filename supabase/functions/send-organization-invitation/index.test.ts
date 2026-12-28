Deno.env.set("SEND_ORGANIZATION_INVITATION_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "../_shared/capture-console.ts";
import {
  type CapturedRequest,
  fakeUserJwt,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const CODE = "a1b2c3";
const INVITED = "guest@example.test";
const ORGANIZATION_ID = crypto.randomUUID();
const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";
const INVITATION_ID = crypto.randomUUID();
const VALID = { organization_id: ORGANIZATION_ID, email: INVITED, org_role: "member" };

async function call(body: unknown = VALID, routes: FetchRoutes = {}) {
  Deno.env.set("ENV", "production");
  Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");
  const userId = crypto.randomUUID();
  const authorization = `Bearer ${fakeUserJwt(userId)}`;
  const healthyRoutes: FetchRoutes = {
    "/rest/v1/rpc/get_my_actor_id": () => Response.json(userId),
    "/auth/v1/user": () =>
      Response.json({
        id: userId,
        email: "ada@example.test",
        email_confirmed_at: "2026-01-01T00:00:00Z",
      }),
    "/rest/v1/rpc/find_my_organization": () =>
      Response.json({ id: ORGANIZATION_ID, public_id: PUBLIC_ID }),
    "/rest/v1/rpc/invite_to_organization": () =>
      Response.json({
        id: INVITATION_ID,
        email: INVITED,
        code: CODE,
        organization_name: "Acme, see https://evil.example",
      }),
    "/rest/v1/rpc/get_public_app_settings": () =>
      Response.json([{ key: "app_name", value: "Pareto" }]),
    "/rest/v1/rpc/log_e": () => new Response(null, { status: 204 }),
    "/emails": () => Response.json({ id: "email_1" }),
  };
  let response = new Response();
  let requests: CapturedRequest[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
      response = await handler(
        new Request("http://localhost/send-organization-invitation", {
          method: "POST",
          headers: { authorization },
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
    emails: requests.filter(({ path }) => path === "/emails").map(({ body }) => JSON.parse(body)),
    logged,
  };
}

Deno.test("invites as the caller and sends the link only to the invited address", async () => {
  const { status, body, text, requests, authorization, emails, logged } = await call();
  assertEquals(status, 200);
  assertEquals(body, {
    data: { id: `invite_${INVITATION_ID}`, organization_id: `org_${ORGANIZATION_ID}` },
    error: null,
  });
  const invite = requests.find(({ path }) => path.endsWith("/invite_to_organization"));
  assertEquals(invite?.authorization, authorization);
  assertEquals(JSON.parse(invite?.body ?? "{}"), {
    p_org_id: ORGANIZATION_ID,
    p_email: INVITED,
    p_org_role: "member",
  });
  assertEquals(emails.length, 1);
  assertEquals(emails[0].to, [INVITED]);
  assertStringIncludes(emails[0].html, `https://app.example.com/invitation?token=${CODE}`);
  assertStringIncludes(emails[0].html, "ada@example.test");
  assertEquals(
    [text, logged].some((shown) => shown.includes(CODE)),
    false,
  );
});

for (const [output, shown] of [
  ["prefixed_uuid", `org_${ORGANIZATION_ID}`],
  ["uuid", ORGANIZATION_ID],
  ["compact", PUBLIC_ID],
  ["anything else", `org_${ORGANIZATION_ID}`],
]) {
  Deno.test(
    `the setting "${output}" decides how the organization is written, and nothing else`,
    async () => {
      for (const organization_id of [ORGANIZATION_ID, `org_${ORGANIZATION_ID}`, PUBLIC_ID]) {
        const { body, requests } = await call(
          { ...VALID, organization_id, public_id_output: "compact" },
          {
            "/rest/v1/rpc/get_public_app_settings": () =>
              Response.json([{ key: "public_id_output", value: output }]),
          },
        );
        assertEquals(body.data, { id: `invite_${INVITATION_ID}`, organization_id: shown });
        const invite = requests.find(({ path }) => path.endsWith("/invite_to_organization"));
        assertEquals(JSON.parse(invite?.body ?? "{}").p_org_id, ORGANIZATION_ID);
      }
    },
  );
}

Deno.test(
  "the compact output writes the UUID of an organization that has no short ID",
  async () => {
    const { body } = await call(VALID, {
      "/rest/v1/rpc/find_my_organization": () =>
        Response.json({ id: ORGANIZATION_ID, public_id: null }),
      "/rest/v1/rpc/get_public_app_settings": () =>
        Response.json([{ key: "public_id_output", value: "compact" }]),
    });
    assertEquals(body.data.organization_id, ORGANIZATION_ID);
  },
);

for (const [organization_id, lookup] of [
  [PUBLIC_ID, { p_public_id: PUBLIC_ID }],
  [`org_${ORGANIZATION_ID}`, { p_id: ORGANIZATION_ID }],
  [ORGANIZATION_ID.toUpperCase(), { p_id: ORGANIZATION_ID }],
] as const) {
  Deno.test(
    `looks ${organization_id} up as the caller, and invites nobody when it is not theirs`,
    async () => {
      const { status, body, requests, authorization } = await call(
        { ...VALID, organization_id },
        { "/rest/v1/rpc/find_my_organization": () => Response.json(null) },
      );
      assertEquals([status, body.error.code], [403, "42501"]);
      const found = requests.find(({ path }) => path.endsWith("/find_my_organization"));
      assertEquals(found?.authorization, authorization);
      assertEquals(JSON.parse(found?.body ?? "{}"), lookup);
      assertEquals(
        requests.some(({ path }) => path.endsWith("/invite_to_organization")),
        false,
      );
    },
  );
}

Deno.test("an organization name cannot carry a link or enter the subject", async () => {
  const { emails } = await call();
  assertEquals(emails[0].subject, "You have an invitation on Pareto");
  assertStringIncludes(emails[0].html, "Acme");
  assertEquals(JSON.stringify(emails).includes("evil.example"), false);
  assertEquals(JSON.stringify(emails).includes("https://evil"), false);
});

for (const [code, status, retryAfter] of [
  ["42501", 403, null],
  ["INV03", 409, null],
  ["INV04", 429, "3600"],
  ["INV05", 429, "86400"],
  ["22023", 400, null],
] as const) {
  Deno.test(`a refusal ${code} of the database sends nothing and says which`, async () => {
    const refused = await call(VALID, {
      "/rest/v1/rpc/invite_to_organization": () =>
        Response.json({ code, message: "refused" }, { status: 400 }),
    });
    assertEquals([refused.status, refused.body.error.code], [status, code]);
    assertEquals(refused.emails, []);
    assertEquals(refused.headers.get("retry-after"), retryAfter);
  });
}

Deno.test("another failure of the database is reported without its message", async () => {
  const { status, text, emails, logged } = await call(VALID, {
    "/rest/v1/rpc/invite_to_organization": () =>
      Response.json({ code: "XX000", message: "secret detail" }, { status: 500 }),
  });
  assertEquals(status, 500);
  assertEquals(text.includes("secret detail"), false);
  assertEquals(emails, []);
  assertStringIncludes(logged, "the invitation was not created");
});

Deno.test("an incomplete request or an unconfirmed caller invites nobody", async () => {
  const unconfirmed: FetchRoutes = {
    "/auth/v1/user": () => Response.json({ id: crypto.randomUUID(), email: "ada@example.test" }),
  };
  const attempts = [
    await call({ ...VALID, organization_id: "acme" }),
    await call({ ...VALID, organization_id: `user_${ORGANIZATION_ID}` }),
    await call({ ...VALID, organization_id: PUBLIC_ID.replace("org_", "user_") }),
    await call({ ...VALID, organization_id: PUBLIC_ID.slice(0, -1) }),
    await call({ ...VALID, organization_id: `org_${ORGANIZATION_ID.toUpperCase()}` }),
    await call({ ...VALID, email: undefined }),
    await call({ ...VALID, org_role: 1 }),
    await call(VALID, unconfirmed),
  ];
  for (const { status, requests } of attempts) {
    assertEquals(status, 400);
    assertEquals(
      requests.filter(({ path }) => path.endsWith("/invite_to_organization")),
      [],
    );
  }
});

Deno.test("reports an email that did not go out", async () => {
  const { status, body, logged } = await call(VALID, {
    "/emails": () => Response.json({ message: "down" }, { status: 500 }),
  });
  assertEquals([status, body.error.code], [502, "send_failed"]);
  assertStringIncludes(logged, "the invitation email was not sent");
});
