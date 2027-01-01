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
import { ONLY_IN_THE_EDIT } from "../_shared/tests/unusable-text.ts";
import { withoutLinks } from "../_shared/without-links.ts";

const { handler } = await import("./index.ts");

const INVITE = "/rest/v1/rpc/invite_to_app";
const VALID = { email: INVITED, app_role: "admin" };
const appInvitation = invitationFunction(handler, INVITE, VALID, {
  [INVITE]: () => Response.json(INVITATION),
});
const { call } = appInvitation;

testWhatEveryInvitationDoes(appInvitation);

Deno.test("invites as the caller and sends the link only to the invited address", async () => {
  const { status, body, text, invites, authorization, emails, logged } = await call();
  assertEquals(status, 200);
  assertEquals(body, { data: { id: INVITATION.id }, error: null });
  const [invite] = invites;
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
  const { invites } = await call({ ...VALID, ...names });
  assertEquals(JSON.parse(invites[0]?.body ?? "{}"), {
    p_email: INVITED,
    p_app_role: "admin",
    p_first_name: "Ana",
    p_last_name: "Ruiz",
  });
  const refused = await call({ ...VALID, first_name: 7 });
  assertEquals([refused.status, refused.invites], [400, []]);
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
    const body = { email: INVITED, app_role: "standard", replaces: INVITATION.id };
    const { status, invites, emails } = await call(body, {
      [INVITE]: () => Response.json({ id: INVITATION.id, email: INVITED, code: "0a1b2c" }),
    });
    assertEquals(status, 200);
    const [again] = invites;
    assertEquals(JSON.parse(again?.body ?? "{}"), {
      p_email: INVITED,
      p_app_role: "standard",
      p_replaces: INVITATION.id,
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
  for (const { status, invites } of attempts) {
    assertEquals([status, invites], [400, []]);
  }
});
