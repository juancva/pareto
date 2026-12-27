import { assertEquals, assertRejects } from "jsr:@std/assert@1";

import { withStubbedFetch } from "./stub-fetch.ts";

async function clientWith(secretKeys: string) {
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
  Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
  Deno.env.set("SUPABASE_SECRET_KEYS", secretKeys);
  const freshModule = `./supabase-client.ts?keys=${encodeURIComponent(secretKeys)}`;
  const { createServiceClient } = await import(freshModule);
  return createServiceClient();
}

const cases = {
  '{"next":"second-key","default":"first-key"}': "first-key",
  '{"next":"second-key"}': "second-key",
};
for (const [keys, used] of Object.entries(cases)) {
  Deno.test(`calls Supabase with ${used} when the project has ${keys}`, async () => {
    const admin = await clientWith(keys);
    await withStubbedFetch({ "/rest/v1/": () => Response.json(null) }, async (requests) => {
      await admin.rpc("log_event");
      assertEquals(requests[0]?.headers.get("apikey"), used);
    });
  });
}

Deno.test("does not start in a project without keys", async () => {
  await assertRejects(() => clientWith("{}"), Error, "SUPABASE_SECRET_KEYS has no key");
});
