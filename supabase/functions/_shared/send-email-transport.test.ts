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

function setEmailEnv(vars: Record<string, string>): void {
  for (const name of ["ENV", "RESEND_API_KEY", "LOCAL_EMAIL_CAPTURE", "EMAIL_REDIRECT_TO"]) {
    if (vars[name]) Deno.env.set(name, vars[name]);
    else Deno.env.delete(name);
  }
}

Deno.test("without a provider key or local capture, delivery fails and is logged", async () => {
  setEmailEnv({ ENV: "production" });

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
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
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

async function recipientsReached(env: Record<string, string>) {
  setEmailEnv({ RESEND_API_KEY: "test-resend-key", ...env });
  let reached: unknown[] = [];
  let errorCode: string | undefined;
  const logged = await captureConsole(() =>
    withStubbedFetch({ "/emails": () => Response.json({ id: "email_1" }) }, async (requests) => {
      errorCode = (await sendViaTransport(message)).error?.code;
      reached = requests.flatMap((request) => JSON.parse(request.body).to);
    }),
  );
  return { reached, errorCode, logged };
}

Deno.test("production writes to the real recipient, even with a leftover redirect", async () => {
  const env = { ENV: "production", EMAIL_REDIRECT_TO: "team@example.com" };
  assertEquals((await recipientsReached(env)).reached, [message.to]);
});

for (const ENV of ["", "development", "staging"]) {
  Deno.test(`ENV="${ENV}" writes only to the redirect address`, async () => {
    const { reached } = await recipientsReached({ ENV, EMAIL_REDIRECT_TO: "team@example.com" });
    assertEquals(reached, ["team@example.com"]);
  });

  Deno.test(`ENV="${ENV}" without a redirect address sends nothing and says why`, async () => {
    const { reached, errorCode, logged } = await recipientsReached({ ENV });
    assertEquals(reached, []);
    assertEquals(errorCode, "EMAIL_005");
    assertStringIncludes(logged, "EMAIL_REDIRECT_TO");
  });
}
