import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { sendViaTransport } from "./send-email-transport.ts";
import { withStubbedFetch } from "./stub-fetch.ts";

Deno.test("without a provider key or local capture, delivery fails and is logged", async () => {
  Deno.env.delete("RESEND_API_KEY");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");

  const loggedErrors: string[] = [];
  const originalError = console.error;
  console.error = (line: string) => loggedErrors.push(line);
  try {
    await withStubbedFetch({}, async (requests) => {
      const result = await sendViaTransport({
        to: "sarah@example.com",
        subject: "Reset your password",
        html: "<p>Hello</p>",
        from: "App <noreply@example.com>",
      });
      assertEquals(result.data, null);
      assertEquals(result.error?.code, "EMAIL_004");
      assertEquals(requests.length, 0);
    });
  } finally {
    console.error = originalError;
  }
  assertStringIncludes(loggedErrors.join("\n"), "RESEND_API_KEY");
});
