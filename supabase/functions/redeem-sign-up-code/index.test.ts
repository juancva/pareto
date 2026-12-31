Deno.env.set("REDEEM_SIGN_UP_CODE_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals } from "jsr:@std/assert@1";

import { answerWithStubbedLogs, withStubbedFetch } from "../_shared/tests/stub-fetch.ts";

const { handler } = await import("./index.ts");

const REDEEM = "/rest/v1/rpc/redeem_sign_up_code";
const ATTEMPT = { email: "ana@example.test", code: "384206" };
const post = (body: string, query = "", headers: HeadersInit = {}) =>
  new Request(`http://localhost/redeem-sign-up-code${query}`, { method: "POST", headers, body });

Deno.test(
  "passes only the email and the code to the database, and returns its answer",
  async () => {
    const answer = { status: "ok", token_hash: "real-token" };
    await withStubbedFetch({ [REDEEM]: () => Response.json(answer) }, async (requests) => {
      const body = JSON.stringify({ ...ATTEMPT, p_code: "000000", select: "status::int" });
      const res = await handler(post(body, "?status=eq.ok", { Prefer: "tx=rollback" }));

      assertEquals(res.status, 200);
      assertEquals(await res.json(), { data: answer, error: null });
      assertEquals(
        requests.map(({ path, query, authorization, headers, body }) => ({
          path,
          query: String(query),
          authorization,
          prefer: headers.get("prefer"),
          body: JSON.parse(body),
        })),
        [
          {
            path: REDEEM,
            query: "",
            authorization: "Bearer test-secret-key",
            prefer: null,
            body: { p_email: ATTEMPT.email, p_code: ATTEMPT.code },
          },
        ],
      );
    });
  },
);

const invalid = {
  "no body": "",
  "a list": "[]",
  "no email": JSON.stringify({ code: "384206" }),
  "a control character in the email": JSON.stringify({ ...ATTEMPT, email: "a\u0000" }),
  "a code that is a number": JSON.stringify({ ...ATTEMPT, code: 384206 }),
  "a code of seven digits": JSON.stringify({ ...ATTEMPT, code: "3842061" }),
  "too much text": JSON.stringify({ ...ATTEMPT, email: "a".repeat(3_000) }),
};
for (const [what, body] of Object.entries(invalid)) {
  Deno.test(`does not reach the database with ${what}`, async () => {
    await withStubbedFetch({}, async (requests) => {
      assertEquals((await handler(post(body))).status, 400);
      assertEquals(requests, []);
    });
  });
}

Deno.test({
  name: "reports a database failure once a minute, without the email or the code",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const failOnce = () =>
      answerWithStubbedLogs(handler, post(JSON.stringify(ATTEMPT)), {
        [REDEEM]: () => Response.json({ message: "down", code: "XX000" }, { status: 500 }),
      });
    const { response, logs } = await failOnce();
    assertEquals(response.status, 500);
    assertEquals((await response.json()).error.code, "unexpected");
    assertEquals(logs.length, 1);
    assertEquals(/ana@example|384206/.test(JSON.stringify(logs)), false);
    assertEquals((await failOnce()).logs, []);
  },
});

Deno.test("refuses other methods and answers the preflight", async () => {
  const send = (method: string) => handler(new Request("http://localhost/x", { method }));
  assertEquals((await send("GET")).status, 405);
  assertEquals((await send("OPTIONS")).status, 204);
});
