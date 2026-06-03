/**
 * P1: send-push edge function guard ordering (method, service-role auth, payload
 * validation). send-push is service-role-only (called by other functions), so the
 * boundary that matters is: reject non-service callers, then validate the payload
 * before any DB/Expo dispatch. The dispatch happy path needs live tokens + Expo and
 * is out of scope here.
 *
 * Runtime: Deno. SEND_PUSH_TEST=1 suppresses the top-level Deno.serve.
 */
Deno.env.set("SEND_PUSH_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

const { handler } = await import("./index.ts");

const URL = "http://localhost/send-push";
const SERVICE_KEY = "test-service-role-key";

function post(body: string, auth = `Bearer ${SERVICE_KEY}`): Request {
  return new Request(URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: auth },
    body,
  });
}

Deno.test("non-POST method returns 405", async () => {
  const res = await handler(new Request(URL, { method: "GET" }));
  assertEquals(res.status, 405);
});

Deno.test("wrong service-role bearer returns 401", async () => {
  const res = await handler(post(JSON.stringify({ user_ids: [], title: "x" }), "Bearer nope"));
  assertEquals(res.status, 401);
});

Deno.test("invalid JSON body returns 400", async () => {
  const res = await handler(post("{not-json"));
  assertEquals(res.status, 400);
});

Deno.test("empty user_ids returns 400", async () => {
  const res = await handler(post(JSON.stringify({ user_ids: [], title: "Hi" })));
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, "VAL_002");
});

Deno.test("non-UUID user_ids returns 400", async () => {
  const res = await handler(post(JSON.stringify({ user_ids: ["not-a-uuid"], title: "Hi" })));
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, "VAL_003");
});

Deno.test("empty title returns 400", async () => {
  const res = await handler(
    post(JSON.stringify({ user_ids: ["00000000-0000-0000-0000-000000000010"], title: "  " })),
  );
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, "VAL_004");
});

Deno.test("invalid notification type returns 400", async () => {
  const res = await handler(
    post(
      JSON.stringify({
        user_ids: ["00000000-0000-0000-0000-000000000010"],
        title: "Hi",
        type: "explode",
      }),
    ),
  );
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, "VAL_006");
});
