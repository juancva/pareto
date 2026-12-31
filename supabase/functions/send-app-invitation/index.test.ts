Deno.env.set("SEND_APP_INVITATION_TEST", "1");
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
import { ONLY_IN_THE_EDIT } from "../_shared/tests/unusable-text.ts";
import { withoutLinks } from "../_shared/without-links.ts";

const { handler } = await import("./index.ts");

const CODE = "d4e5f6";
const INVITED = "guest@example.test";
const INVITER = "ada@example.test";
const INVITATION_ID = crypto.randomUUID();
const VERSIONS = "/rest/v1/email_template_versions";
const INVITE = "/rest/v1/rpc/invite_to_app";
const VALID = { email: INVITED, app_role: "admin" };

async function call(
  body: unknown = VALID,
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
    [INVITE]: () => Response.json({ id: INVITATION_ID, email: INVITED, code: CODE }),
    [VERSIONS]: () => Response.json([]),
    "/rest/v1/rpc/log_e": () => new Response(null, { status: 204 }),
    "/emails": () => Response.json({ id: "email_1" }),
  };
  let response = new Response();
  let requests: CapturedRequest[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
      response = await handler(
        new Request("http://localhost/send-app-invitation", {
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
    emails: requests.filter(({ path }) => path === "/emails").map(({ body }) => JSON.parse(body)),
    logged,
  };
}

const invitesIn = (requests: CapturedRequest[]) => requests.filter(({ path }) => path === INVITE);

Deno.test("invites as the caller and sends the link only to the invited address", async () => {
  const { status, body, text, requests, authorization, emails, logged } = await call();
  assertEquals(status, 200);
  assertEquals(body, { data: { id: INVITATION_ID }, error: null });
  const [invite] = invitesIn(requests);
  assertEquals(invite?.authorization, authorization);
  assertEquals(JSON.parse(invite?.body ?? "{}"), {
    p_email: INVITED,
    p_app_role: "admin",
  });
  assertEquals(emails.length, 1);
  assertEquals(emails[0].to, [INVITED]);
  const link = `https://app.example.com/invitation?token=${CODE}`;
  assertStringIncludes(emails[0].html, link);
  assertStringIncludes(emails[0].text, link);
  assertEquals(
    [text, logged].some((shown) => shown.includes(CODE)),
    false,
  );
  assertEquals(emails[0].subject, `You're invited to ${brand.appName}`);
  for (const part of [emails[0].html, emails[0].text]) {
    assertStringIncludes(part, withoutLinks(INVITER));
    assertStringIncludes(part, "7 days");
    assertStringIncludes(part, "only works for this email address");
    assertEquals(part.includes("Your bank"), false);
    assertStringIncludes(part, "invited you to open an account.");
    assertEquals(part.includes(`invited you to ${brand.appName}`), false);
    assertEquals(/\{\{|\}\}/.test(part), false);
  }
});

Deno.test("passes the name on, and refuses one that is not text before it asks", async () => {
  const names = { first_name: "Ana", last_name: "Ruiz" };
  const { requests } = await call({ ...VALID, ...names });
  assertEquals(JSON.parse(invitesIn(requests)[0]?.body ?? "{}"), {
    p_email: INVITED,
    p_app_role: "admin",
    p_first_name: "Ana",
    p_last_name: "Ruiz",
  });
  const refused = await call({ ...VALID, first_name: 7 });
  assertEquals([refused.status, invitesIn(refused.requests)], [400, []]);
});

Deno.test("a text saved before the invitation had an inviter still goes out", async () => {
  const saved = {
    subject: "Come to {{app_name}}",
    body: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: `${ONLY_IN_THE_EDIT} It lasts {{expires_in}}.` }],
        },
        { type: "emailButton" },
      ],
    },
    button_label: "Join",
    button_url: null,
  };
  const { emails, logged } = await call(VALID, { [VERSIONS]: () => Response.json([saved]) });
  assertEquals(emails[0].subject, `Come to ${brand.appName}`);
  assertStringIncludes(emails[0].text, `${ONLY_IN_THE_EDIT} It lasts 7 days.`);
  assertEquals(logged.includes("the original email was used"), false);
});

for (const [code, status] of [
  ["22023", 400],
  ["28000", 401],
  ["42501", 403],
  ["INV06", 409],
  ["INV07", 409],
  ["INV10", 409],
] as const) {
  Deno.test(`a refusal ${code} of the database sends nothing and says which`, async () => {
    const refused = await call(VALID, {
      [INVITE]: () => Response.json({ code, message: "refused" }, { status: 400 }),
    });
    assertEquals([refused.status, refused.body.error.code], [status, code]);
    assertEquals(refused.emails, []);
    assertEquals(refused.headers.get("retry-after"), null);
  });
}

for (const code of ["INV08", "INV09"]) {
  Deno.test(`the limit ${code} tells the browser when the next send passes`, async () => {
    const refused = await call(VALID, {
      [INVITE]: () => Response.json({ code, message: "refused", details: "4321" }, { status: 400 }),
    });
    assertEquals([refused.status, refused.body.error.code], [429, code]);
    assertEquals(refused.emails, []);
    assertEquals(refused.headers.get("retry-after"), "4321");
    assertEquals(refused.headers.get("access-control-expose-headers"), "Retry-After");
  });
}

Deno.test(
  "an admin over the limit of the Data API hears when to come back, and nobody is alerted",
  async () => {
    const refused = await call(VALID, { [INVITE]: () => refusedByTheCallLimit(17) });
    assertEquals([refused.status, refused.body.error.code], [429, "rate_limit_exceeded"]);
    assertEquals(refused.headers.get("retry-after"), "17");
    assertEquals([refused.emails, refused.logged], [[], ""]);
  },
);

Deno.test(
  "sends again only the invitation it is told, with the role chosen now and the new link",
  async () => {
    const body = { email: INVITED, app_role: "standard", replaces: INVITATION_ID };
    const { status, requests, emails } = await call(body, {
      [INVITE]: () => Response.json({ id: INVITATION_ID, email: INVITED, code: "0a1b2c" }),
    });
    assertEquals(status, 200);
    const [again] = invitesIn(requests);
    assertEquals(JSON.parse(again?.body ?? "{}"), {
      p_email: INVITED,
      p_app_role: "standard",
      p_replaces: INVITATION_ID,
    });
    assertStringIncludes(emails[0].html, "https://app.example.com/invitation?token=0a1b2c");
  },
);

Deno.test("fifty invitations in a row pass", async () => {
  const userId = crypto.randomUUID();
  const statuses: number[] = [];
  for (let sent = 0; sent < 50; sent++) {
    statuses.push((await call(VALID, {}, { userId })).status);
  }
  assertEquals(new Set(statuses), new Set([200]));
});

Deno.test("another failure of the database is reported without its message", async () => {
  const { status, text, emails, logged } = await call(VALID, {
    [INVITE]: () => Response.json({ code: "XX000", message: "secret detail" }, { status: 500 }),
  });
  assertEquals(status, 500);
  assertEquals(text.includes("secret detail"), false);
  assertEquals(emails, []);
  assertStringIncludes(logged, "the invitation was not created");
});

Deno.test("an incomplete request or an unconfirmed caller invites nobody", async () => {
  const unconfirmed: FetchRoutes = {
    "/auth/v1/user": () => Response.json({ id: crypto.randomUUID(), email: INVITER }),
  };
  const attempts = [
    await call({ ...VALID, email: undefined }),
    await call({ ...VALID, app_role: 1 }),
    await call({ ...VALID, replaces: "yes" }),
    await call(VALID, unconfirmed),
  ];
  for (const { status, requests } of attempts) {
    assertEquals(status, 400);
    assertEquals(invitesIn(requests), []);
  }
});

Deno.test("reports an email that did not go out", async () => {
  const { status, body, logged } = await call(VALID, {
    "/emails": () => Response.json({ message: "down" }, { status: 500 }),
  });
  assertEquals([status, body.error.code], [502, "send_failed"]);
  assertStringIncludes(logged, "the invitation email was not sent");
  assertEquals(logged.includes(CODE), false);
});

Deno.test("invites nobody when the email cannot be prepared", async () => {
  const { status, requests } = await call(VALID, {}, { siteUrl: "not an address" });
  assertEquals(status, 500);
  assertEquals(invitesIn(requests), []);
});

Deno.test("invites nobody when no email can be sent", async () => {
  Deno.env.set("RESEND_FROM_EMAIL", "nobody");
  try {
    const { status, requests } = await call(VALID);
    assertEquals([status, invitesIn(requests)], [500, []]);
  } finally {
    Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
  }
});
