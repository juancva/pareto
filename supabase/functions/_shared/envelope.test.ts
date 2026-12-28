Deno.env.set("ENV", "development");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com, https://admin.example.com");

import { assertEquals } from "jsr:@std/assert@1";

const { envelopeError, envelopeOk } = await import("./envelope.ts");

const allowedOrigin = (response: Response) => response.headers.get("Access-Control-Allow-Origin");

Deno.test("only a listed origin may read an answer from the browser", () => {
  const answersFor = (origin?: string | null) => [
    envelopeOk("saved", { origin }),
    envelopeError("forbidden", "No access", 403, { origin }),
  ];
  for (const origin of ["https://app.example.com", "https://admin.example.com"]) {
    assertEquals(answersFor(origin).map(allowedOrigin), [origin, origin]);
  }
  for (const origin of ["https://evil.example.com", "null", "", null, undefined]) {
    assertEquals(answersFor(origin).map(allowedOrigin), [null, null]);
  }
});

Deno.test("an answer carries its data or its error, never both, with its status", async () => {
  const answers = [
    envelopeOk({ id: 1 }),
    envelopeOk({ id: 1 }, { status: 201 }),
    envelopeError("not_found", "No such user", 404),
  ];
  assertEquals(
    await Promise.all(answers.map(async (answer) => [answer.status, await answer.json()])),
    [
      [200, { data: { id: 1 }, error: null }],
      [201, { data: { id: 1 }, error: null }],
      [404, { data: null, error: { code: "not_found", message: "No such user" } }],
    ],
  );
  assertEquals(answers[0]?.headers.get("Content-Type"), "application/json");
});
