Deno.env.set("SEND_ORGANIZATION_INVITATION_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { brand } from "../_shared/brand.ts";
import { captureConsole } from "../_shared/tests/capture-console.ts";
import {
  type CapturedRequest,
  fakeUserJwt,
  type FetchRoutes,
  refusedByTheCallLimit,
  withStubbedFetch,
} from "../_shared/tests/stub-fetch.ts";
import { ONLY_IN_THE_EDIT, whileTheFirstRenderFails } from "../_shared/tests/unusable-text.ts";
import { withoutLinks } from "../_shared/without-links.ts";

const { handler } = await import("./index.ts");

const CODE = "a1b2c3";
const INVITED = "guest@example.test";
const ORGANIZATION_ID = crypto.randomUUID();
const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";
const INVITATION_ID = crypto.randomUUID();
const VERSIONS = "/rest/v1/email_template_versions";
const INVITE = "/rest/v1/rpc/invite_to_organization";
const VALID = { organization_id: PUBLIC_ID, email: " Guest@Example.test ", org_role: "member" };

async function call(
  body: unknown = VALID,
  routes: FetchRoutes = {},
  siteUrl = "https://app.example.com",
) {
  Deno.env.set("ENV", "production");
  Deno.env.set("NEXT_PUBLIC_SITE_URL", siteUrl);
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
    "/rest/v1/rpc/find_my_organization": () => Response.json({ id: ORGANIZATION_ID }),
    "/rest/v1/rpc/invite_to_organization": () =>
      Response.json({
        id: INVITATION_ID,
        email: INVITED,
        code: CODE,
        organization_name: "Acme, see https://evil.example",
      }),
    [VERSIONS]: () => Response.json([]),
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
    data: { id: INVITATION_ID, organization_id: PUBLIC_ID },
    error: null,
  });
  const invite = requests.find(({ path }) => path.endsWith("/invite_to_organization"));
  assertEquals(invite?.authorization, authorization);
  assertEquals(JSON.parse(invite?.body ?? "{}"), {
    p_org_id: ORGANIZATION_ID,
    p_email: VALID.email,
    p_org_role: "member",
  });
  assertEquals(emails.length, 1);
  assertEquals(emails[0].to, [INVITED]);
  assertStringIncludes(emails[0].html, `https://app.example.com/invitation?token=${CODE}`);
  const link = `https://app.example.com/invitation?token=${CODE}`;
  assertEquals(emails[0].html.split(link).length - 1, 3, "the button, and the link below it");
  assertStringIncludes(emails[0].text, link);
  assertEquals(/\{\{|\}\}/.test(emails[0].text), false);
  assertStringIncludes(emails[0].html, withoutLinks("ada@example.test"));
  assertEquals((emails[0].html + emails[0].text).includes("ada@example.test"), false);
  assertEquals(
    [text, logged].some((shown) => shown.includes(CODE)),
    false,
  );
});

Deno.test(
  "looks the organization up as the caller, and invites nobody when it is not theirs",
  async () => {
    const { status, body, requests, authorization } = await call(VALID, {
      "/rest/v1/rpc/find_my_organization": () => Response.json(null),
    });
    assertEquals([status, body.error.code], [403, "42501"]);
    const found = requests.find(({ path }) => path.endsWith("/find_my_organization"));
    assertEquals(found?.authorization, authorization);
    assertEquals(JSON.parse(found?.body ?? "{}"), { p_public_id: PUBLIC_ID });
    assertEquals(
      requests.some(({ path }) => path.endsWith("/invite_to_organization")),
      false,
    );
  },
);

Deno.test("an organization name cannot carry a link or enter the subject", async () => {
  const { emails } = await call();
  assertEquals(emails[0].subject, `You're invited to an organization on ${brand.appName}`);
  assertStringIncludes(emails[0].html, "Acme");
  assertEquals(JSON.stringify(emails).includes("evil.example"), false);
  assertEquals(JSON.stringify(emails).includes("https://evil"), false);
});

const editedInvitation = {
  subject: "Come to {{app_name}}",
  body: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "{{inviter_email}} asks you to join {{organization_name}}." },
        ],
      },
      { type: "paragraph", content: [{ type: "text", text: ONLY_IN_THE_EDIT }] },
      { type: "emailButton" },
    ],
  },
  button_label: "Join",
  button_url: null,
};

Deno.test("an edited invitation goes out filled, and was read before the invitation", async () => {
  const { emails, requests } = await call(VALID, {
    [VERSIONS]: () => Response.json([editedInvitation]),
  });
  assertEquals(emails[0].subject, `Come to ${brand.appName}`);
  assertStringIncludes(emails[0].html, `${withoutLinks("ada@example.test")} asks you to join Acme`);
  assertStringIncludes(emails[0].html, ONLY_IN_THE_EDIT);
  assertStringIncludes(emails[0].text, ONLY_IN_THE_EDIT);
  assertEquals(emails[0].html.includes("evil.example"), false);
  const paths = requests.map(({ path }) => path);
  assertEquals(paths.indexOf(VERSIONS) < paths.indexOf(INVITE), true);
});

function assertOriginalInvitation(sent: Awaited<ReturnType<typeof call>>) {
  assertEquals([sent.status, sent.emails.length], [200, 1]);
  assertEquals(sent.emails[0].subject, `You're invited to an organization on ${brand.appName}`);
  assertStringIncludes(sent.emails[0].html, `/invitation?token=${CODE}`);
  assertEquals(sent.requests.filter(({ path }) => path === INVITE).length, 1);
  assertStringIncludes(sent.logged, "the original email was used");
  assertEquals(sent.logged.includes(CODE), false);
}

Deno.test("a render that fails sends the original invitation, with its only link", async () => {
  const stored = { [VERSIONS]: () => Response.json([editedInvitation]) };
  const sent = await whileTheFirstRenderFails(() => call(VALID, stored));
  assertOriginalInvitation(sent);
  assertEquals((sent.emails[0].html + sent.emails[0].text).includes(ONLY_IN_THE_EDIT), false);
});

for (const [code, status, retryAfter] of [
  ["42501", 403, null],
  ["INV03", 409, null],
  ["INV04", 429, "120"],
  ["INV05", 429, "4000"],
  ["22023", 400, null],
] as const) {
  Deno.test(`a refusal ${code} of the database sends nothing and says which`, async () => {
    const refused = await call(VALID, {
      "/rest/v1/rpc/invite_to_organization": () =>
        Response.json({ code, message: "refused", details: retryAfter }, { status: 400 }),
    });
    assertEquals([refused.status, refused.body.error.code], [status, code]);
    assertEquals(refused.emails, []);
    assertEquals(refused.headers.get("retry-after"), retryAfter);
  });
}

for (const refusedCall of ["find_my_organization", "invite_to_organization"]) {
  Deno.test(
    `over the limit of the Data API in ${refusedCall}, the caller hears when to come back and nobody is alerted`,
    async () => {
      const refused = await call(VALID, {
        [`/rest/v1/rpc/${refusedCall}`]: () => refusedByTheCallLimit(17),
      });
      assertEquals([refused.status, refused.body.error.code], [429, "rate_limit_exceeded"]);
      assertEquals(refused.headers.get("retry-after"), "17");
      assertEquals([refused.emails, refused.logged], [[], ""]);
    },
  );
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
    await call({ ...VALID, organization_id: undefined }),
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

Deno.test("invites nobody when the email cannot be prepared", async () => {
  const { status, requests } = await call(VALID, {}, "not an address");
  assertEquals(status, 500);
  assertEquals(
    requests.some(({ path }) => path.endsWith("/invite_to_organization")),
    false,
  );
});

Deno.test("invites nobody when no email can be sent", async () => {
  Deno.env.set("RESEND_FROM_EMAIL", "nobody");
  try {
    const { status, requests } = await call(VALID);
    assertEquals(
      [status, requests.filter(({ path }) => path.endsWith("/invite_to_organization"))],
      [500, []],
    );
  } finally {
    Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
  }
});
