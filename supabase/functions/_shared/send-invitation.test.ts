import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { appInvitation, CODE, organizationInvitation } from "./tests/call-invitation.ts";

for (const [name, { call, invite, valid }] of Object.entries({
  "send-app-invitation": appInvitation,
  "send-organization-invitation": organizationInvitation,
})) {
  Deno.test(
    `${name}: another failure of the database is reported without its message`,
    async () => {
      const { status, text, emails, logged } = await call(valid, {
        [invite]: () => Response.json({ code: "XX000", message: "secret detail" }, { status: 500 }),
      });
      assertEquals(status, 500);
      assertEquals(text.includes("secret detail"), false);
      assertEquals(emails, []);
      assertStringIncludes(logged, "the invitation was not created");
    },
  );

  Deno.test(`${name}: reports an email that did not go out`, async () => {
    const { status, body, logged } = await call(valid, {
      "/emails": () => Response.json({ message: "down" }, { status: 500 }),
    });
    assertEquals([status, body.error.code], [502, "send_failed"]);
    assertStringIncludes(logged, "the invitation email was not sent");
    assertEquals(logged.includes(CODE), false);
  });

  Deno.test(`${name}: invites nobody when the email cannot be prepared`, async () => {
    const { status, invites } = await call(valid, {}, { siteUrl: "not an address" });
    assertEquals([status, invites], [500, []]);
  });

  Deno.test(`${name}: invites nobody when no email can be sent`, async () => {
    Deno.env.set("RESEND_FROM_EMAIL", "nobody");
    try {
      const { status, invites } = await call();
      assertEquals([status, invites], [500, []]);
    } finally {
      Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
    }
  });
}
