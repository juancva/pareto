/**
 * P1: storage-create-upload-url guard ordering (CORS, method, auth). This EF mints
 * a signed upload URL; the boundary that matters is rejecting unauthenticated
 * callers before any storage/DB work. The signed-URL happy path needs a live user
 * + storage and is covered by the gated integration layer, not here.
 *
 * Runtime: Deno. STORAGE_CREATE_UPLOAD_URL_TEST=1 suppresses top-level Deno.serve.
 */
Deno.env.set("STORAGE_CREATE_UPLOAD_URL_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

const { handler } = await import("./index.ts");

const URL = "http://localhost/storage-create-upload-url";

Deno.test("OPTIONS preflight returns 204", async () => {
  const res = await handler(new Request(URL, { method: "OPTIONS" }));
  assertEquals(res.status, 204);
  await res.body?.cancel();
});

Deno.test("non-POST method returns 405", async () => {
  const res = await handler(new Request(URL, { method: "GET" }));
  assertEquals(res.status, 405);
  await res.text();
});

Deno.test("missing Authorization header returns 401", async () => {
  const res = await handler(new Request(URL, { method: "POST", body: "{}" }));
  assertEquals(res.status, 401);
});

Deno.test({
  name: "invalid bearer token returns 401",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const res = await handler(
      new Request(URL, {
        method: "POST",
        headers: { authorization: "Bearer not-a-real-jwt" },
        body: "{}",
      }),
    );
    assertEquals(res.status, 401);
  },
});
