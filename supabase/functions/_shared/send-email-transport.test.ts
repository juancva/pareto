import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "./capture-console.ts";
import { sendViaTransport } from "./send-email-transport.ts";
import { withStubbedFetch } from "./stub-fetch.ts";

const message = {
  to: "sarah@example.com",
  subject: "Reset your password",
  html: "<p>Hello</p>",
  from: "App <noreply@example.com>",
};

Deno.test("without a provider key or local capture, delivery fails and is logged", async () => {
  Deno.env.delete("RESEND_API_KEY");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");

  const logged = await captureConsole(() =>
    withStubbedFetch({}, async (requests) => {
      const result = await sendViaTransport(message);
      assertEquals(result.data, null);
      assertEquals(result.error?.code, "EMAIL_004");
      assertEquals(requests.length, 0);
    }),
  );
  assertStringIncludes(logged, "RESEND_API_KEY");
});

Deno.test("the logs never show who received the email", async () => {
  Deno.env.set("RESEND_API_KEY", "test-resend-key");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");
  const providerAnswers = [
    () => Response.json({ id: "email_1" }),
    () =>
      Response.json(
        { name: "validation_error", message: `Invalid to field: ${message.to}` },
        { status: 422 },
      ),
  ];

  for (const answer of providerAnswers) {
    const logged = await captureConsole(() =>
      withStubbedFetch({ "/emails": answer }, async (requests) => {
        await sendViaTransport(message);
        assertEquals(requests.length, 1);
      }),
    );
    assertStringIncludes(logged, message.subject);
    assertEquals(logged.includes("sarah"), false);
    assertEquals(logged.includes("example.com"), false);
  }
});
