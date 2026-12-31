Deno.env.set("ENV", "production");
Deno.env.delete("ALLOWED_ORIGINS");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals } from "jsr:@std/assert@1";

import { answerWithStubbedLogs } from "./tests/stub-fetch.ts";

const { databaseEndpoint } = await import("./database-endpoint.ts");
const { envelopeOk } = await import("./envelope.ts");

const post = (body: string) =>
  new Request("http://localhost/test", {
    method: "POST",
    headers: { apikey: "test-secret-key" },
    body,
  });

Deno.test("a throw is reported with what the function knew, and answers 500", async () => {
  const broken = databaseEndpoint("broken", async ({ errorContext }) => {
    errorContext.notice = "password_paused";
    throw new Error("raw sql text");
  });
  const { response, logs } = await answerWithStubbedLogs(broken, post("{}"));
  const answer = await response.text();
  assertEquals([response.status, JSON.parse(answer).error.code], [500, "unexpected"]);
  assertEquals(answer.includes("raw sql text"), false);
  assertEquals(
    logs.map(({ p_source, p_context }) => [p_source, p_context]),
    [["broken", { notice: "password_paused", error: "raw sql text" }]],
  );
});

for (const [what, body, status] of [
  ["an oversized body", JSON.stringify({ text: "x".repeat(2_000) }), 413],
  ["a body that is not an object", "[]", 400],
] as const) {
  Deno.test(`${what} is refused and reported, even with a valid key`, async () => {
    let isReached = false;
    const handler = databaseEndpoint("bodies", async () => {
      isReached = true;
      return envelopeOk(null);
    });
    const { response, logs } = await answerWithStubbedLogs(handler, post(body));
    assertEquals([response.status, isReached, logs.length], [status, false, 1]);
  });
}
