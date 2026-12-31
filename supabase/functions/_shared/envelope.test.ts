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
