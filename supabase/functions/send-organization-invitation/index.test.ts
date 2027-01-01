import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { brand } from "../_shared/brand.ts";
import {
  CODE,
  INVITATION,
  invitationFunction,
  INVITED,
  INVITER,
  testWhatEveryInvitationDoes,
  VERSIONS,
} from "../_shared/tests/call-invitation.ts";
import { type FetchRoutes, refusedByTheCallLimit } from "../_shared/tests/stub-fetch.ts";
import { ONLY_IN_THE_EDIT, whileTheFirstRenderFails } from "../_shared/tests/unusable-text.ts";
import { withoutLinks } from "../_shared/without-links.ts";

const { handler } = await import("./index.ts");

const ORGANIZATION_ID = crypto.randomUUID();
const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";
const INVITE = "/rest/v1/rpc/invite_to_organization";
const VALID = { organization_id: PUBLIC_ID, email: " Guest@Example.test ", org_role: "member" };
const organizationInvitation = invitationFunction(handler, INVITE, VALID, {
  "/rest/v1/rpc/find_my_organization": () => Response.json({ id: ORGANIZATION_ID }),
  [INVITE]: () =>
    Response.json({ ...INVITATION, organization_name: "Acme, see https://evil.example" }),
});
const { call } = organizationInvitation;

testWhatEveryInvitationDoes(organizationInvitation);

Deno.test("invites as the caller and sends the link only to the invited address", async () => {
  const { status, body, text, invites, authorization, emails, logged } = await call();
  assertEquals(status, 200);
  assertEquals(body, {
    data: { id: INVITATION.id, organization_id: PUBLIC_ID },
    error: null,
  });
  const [invite] = invites;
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
  assertStringIncludes(emails[0].html, withoutLinks(INVITER));
  assertEquals((emails[0].html + emails[0].text).includes(INVITER), false);
  assertEquals(
    [text, logged].some((shown) => shown.includes(CODE)),
    false,
  );
});

Deno.test(
  "looks the organization up as the caller, and invites nobody when it is not theirs",
  async () => {
    const { status, body, requests, invites, authorization } = await call(VALID, {
      "/rest/v1/rpc/find_my_organization": () => Response.json(null),
    });
    assertEquals([status, body.error.code], [403, "42501"]);
    const found = requests.find(({ path }) => path.endsWith("/find_my_organization"));
    assertEquals(found?.authorization, authorization);
    assertEquals(JSON.parse(found?.body ?? "{}"), { p_public_id: PUBLIC_ID });
    assertEquals(invites, []);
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
  assertStringIncludes(emails[0].html, `${withoutLinks(INVITER)} asks you to join Acme`);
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
  assertEquals(sent.invites.length, 1);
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
      [INVITE]: () =>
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

Deno.test("an incomplete request or an unconfirmed caller invites nobody", async () => {
  const unconfirmed: FetchRoutes = {
    "/auth/v1/user": () => Response.json({ id: crypto.randomUUID(), email: INVITER }),
  };
  const attempts = [
    await call({ ...VALID, organization_id: undefined }),
    await call({ ...VALID, email: undefined }),
    await call({ ...VALID, org_role: 1 }),
    await call(VALID, unconfirmed),
  ];
  for (const { status, invites } of attempts) {
    assertEquals([status, invites], [400, []]);
  }
});
