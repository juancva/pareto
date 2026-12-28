import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "./capture-console.ts";
import { sendEmail, type SendEmailResult } from "./email.ts";
import { type CapturedRequest, type FetchRoutes, withStubbedFetch } from "./stub-fetch.ts";

const message = {
  to: "sarah@example.test",
  subject: "Reset your password",
  html: "<p>Hello</p>",
  from: "App <noreply@example.test>",
};

async function send(answer: FetchRoutes[string], overrides: Partial<typeof message> = {}) {
  Deno.env.set("RESEND_API_KEY", "test-resend-key");
  let result: SendEmailResult | undefined;
  let sent: CapturedRequest[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch({ "/emails": answer }, async (requests) => {
      result = await sendEmail({
        ...message,
        text: "Hello",
        idempotencyKey: "key-1",
        ...overrides,
      });
      sent = requests;
    }),
  );
  const entries = logged
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  return { result, sent, entries };
}

const rejectedAs = (name: string, status: number) => () =>
  Response.json({ name, message: "no", statusCode: status }, { status });

Deno.test("the provider gets the whole email and the key that stops repeats", async () => {
  const { result, sent, entries } = await send(() => Response.json({ id: "email_1" }));
  assertEquals(result, { data: { id: "email_1" }, error: null });
  assertEquals(JSON.parse(sent[0]?.body ?? ""), { ...message, to: [message.to], text: "Hello" });
  assertEquals(sent[0]?.headers.get("idempotency-key"), "key-1");
  assertEquals(
    entries.map(({ level, source, message, context }) => [
      level,
      source,
      message,
      context.statusCode,
    ]),
    [["info", "integration:resend", "outbound email sent", 200]],
  );
});

for (const name of ["concurrent_idempotent_requests", "invalid_idempotent_request"]) {
  Deno.test(`${name} means it was already requested: no id and no error`, async () => {
    const { result, entries } = await send(rejectedAs(name, 409));
    assertEquals(result, { data: null, error: null });
    assertEquals(
      entries.map(({ level }) => level),
      ["info"],
    );
  });
}

Deno.test("a rejected email is logged as an error and as an integration failure", async () => {
  const { result, entries } = await send(rejectedAs("validation_error", 422));
  assertEquals(result?.error?.code, "EMAIL_001");
  assertEquals(
    entries.map(({ level, source, context }) => [level, source, context.statusCode]),
    [
      ["error", "email", undefined],
      ["info", "integration:resend", 422],
    ],
  );
});

Deno.test("a blank recipient never reaches the provider", async () => {
  const { result, sent, entries } = await send(() => Response.json({}), { to: "  " });
  assertEquals(result?.error?.code, "EMAIL_003");
  assertEquals(sent, []);
  assertStringIncludes(entries[0].message, "empty recipients");
});
