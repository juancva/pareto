import { assertEquals, assertRejects } from "jsr:@std/assert@1";

import { withStubbedFetch } from "./tests/stub-fetch.ts";

async function moduleWith(secretKeys: string) {
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
  Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
  Deno.env.set("SUPABASE_SECRET_KEYS", secretKeys);
  const freshModule = `./supabase-client.ts?keys=${encodeURIComponent(secretKeys)}`;
  return await import(freshModule);
}

Deno.test("calls Supabase with the default key when the project has more than one", async () => {
  const { createServiceClient } = await moduleWith('{"next":"second-key","default":"first-key"}');
  const admin = createServiceClient();
  await withStubbedFetch({ "/rest/v1/": () => Response.json(null) }, async (requests) => {
    await admin.rpc("has_welcome_email");
    assertEquals(requests[0]?.headers.get("apikey"), "first-key");
  });
});

for (const blank of ["", "  "]) {
  Deno.test(`refuses to start with ${JSON.stringify(blank)} as one of its keys`, async () => {
    const keys = JSON.stringify({ default: "first-key", next: blank });
    await assertRejects(() => moduleWith(keys), Error, "SUPABASE_SECRET_KEYS");
  });
}

Deno.test("takes any of the secret keys, and never a missing or empty one", async () => {
  const { hasSecretKey } = await moduleWith('{"default":"first-key","next":"second-key"}');
  const isTaken = (headers: HeadersInit) =>
    hasSecretKey(new Request("http://localhost", { headers }));
  assertEquals(isTaken({ apikey: "first-key" }), true);
  assertEquals(isTaken({ apikey: "second-key" }), true);
  assertEquals(isTaken({ apikey: "wrong-key" }), false);
  assertEquals(isTaken({ apikey: "" }), false);
  assertEquals(isTaken({}), false);
});
