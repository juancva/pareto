import { assertEquals } from "jsr:@std/assert@1";

import { withStubbedFetch } from "./stub-fetch.ts";

async function clientWith(secretKeys: string) {
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
  Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
  Deno.env.set("SUPABASE_SECRET_KEYS", secretKeys);
  const freshModule = `./supabase-client.ts?keys=${encodeURIComponent(secretKeys)}`;
  const { createServiceClient } = await import(freshModule);
  return createServiceClient();
}

Deno.test("calls Supabase with the default key when the project has more than one", async () => {
  const admin = await clientWith('{"next":"second-key","default":"first-key"}');
  await withStubbedFetch({ "/rest/v1/": () => Response.json(null) }, async (requests) => {
    await admin.rpc("log_event");
    assertEquals(requests[0]?.headers.get("apikey"), "first-key");
  });
});
