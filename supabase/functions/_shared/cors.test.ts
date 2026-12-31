Deno.env.set("ENV", "development");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com, https://admin.example.com");

import { assertEquals, assertRejects } from "jsr:@std/assert@1";

import { envelopeError } from "./envelope.ts";

const { allowBrowsers } = await import("./cors.ts");

Deno.test(
  "only a listed origin may read an answer from the browser, or its preflight",
  async () => {
    const handler = allowBrowsers(async () => envelopeError("forbidden", "No access", 403));
    const allowedOrigins = async (origin?: string) => {
      const headers: HeadersInit = origin === undefined ? {} : { origin };
      const answers = ["POST", "OPTIONS"].map((method) =>
        handler(new Request("http://localhost/", { method, headers })),
      );
      return (await Promise.all(answers)).map((answer) =>
        answer.headers.get("Access-Control-Allow-Origin"),
      );
    };
    for (const origin of ["https://app.example.com", "https://admin.example.com"]) {
      assertEquals(await allowedOrigins(origin), [origin, origin]);
    }
    for (const origin of ["https://evil.example.com", "null", "", undefined]) {
      assertEquals(await allowedOrigins(origin), [null, null]);
    }
  },
);

Deno.test("an unset ENV counts as production, so missing origins stop the boot", async () => {
  const saved = { ENV: Deno.env.get("ENV"), ALLOWED_ORIGINS: Deno.env.get("ALLOWED_ORIGINS") };
  Deno.env.delete("ENV");
  Deno.env.delete("ALLOWED_ORIGINS");
  try {
    await assertRejects(() => import("./cors.ts?unset-env"), Error, "ALLOWED_ORIGINS must be set");
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value !== undefined) Deno.env.set(name, value);
    }
  }
});
