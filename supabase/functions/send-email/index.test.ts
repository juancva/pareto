/**
 * P1: send-email edge function guard ordering (method, rate-limit key, auth,
 * payload validation). These are the boundaries whose failure would let the
 * function send arbitrary email or be brute-forced. The render + transport happy
 * path needs a live template + Resend and is smoke-covered (B5), not here.
 *
 * Runtime: Deno. Run:
 *   deno test --allow-env --allow-net supabase/functions/send-email/index.test.ts
 *
 * SEND_EMAIL_TEST=1 suppresses the top-level Deno.serve so the test process exits.
 * Env is set before the dynamic import (the shared client validates SUPABASE_* at
 * module load).
 */
Deno.env.set("SEND_EMAIL_TEST", "1");
Deno.env.set("ENV", "development"); // _shared/cors.ts throws at load without this or ALLOWED_ORIGINS
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

const { handler } = await import("./index.ts");

const URL = "http://localhost/send-email";

function post(headers: Record<string, string>, body?: string): Request {
  return new Request(URL, { method: "POST", headers, body: body ?? "{}" });
}

Deno.test("OPTIONS preflight returns 200", async () => {
  const res = await handler(new Request(URL, { method: "OPTIONS" }));
  assertEquals(res.status, 200);
});

Deno.test("non-POST method returns 405", async () => {
  const res = await handler(new Request(URL, { method: "GET" }));
  assertEquals(res.status, 405);
});

Deno.test("missing client IP header returns 400 (fail-closed rate-limit key)", async () => {
  // No cf-connecting-ip / x-real-ip / x-forwarded-for -> no rate-limit key.
  const res = await handler(post({ "content-type": "application/json" }));
  assertEquals(res.status, 400);
  const json = await res.json();
  assertEquals(json.error.code, "VAL_006");
});

Deno.test("missing Authorization header returns 401", async () => {
  const res = await handler(
    post({ "content-type": "application/json", "x-real-ip": "203.0.113.10" }),
  );
  assertEquals(res.status, 401);
  const json = await res.json();
  assertEquals(json.error.code, "AUTH_001");
});

// sanitize* disabled: createAuthClient() builds a supabase-js client whose
// background auth timer outlives the request (harmless in the per-request EF
// runtime, but Deno's leak detector flags it).
Deno.test({
  name: "invalid bearer token returns 401",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    // getUser() hits local GoTrue and rejects the bogus token.
    const res = await handler(
      post({
        "content-type": "application/json",
        "x-real-ip": "203.0.113.11",
        authorization: "Bearer not-a-real-jwt",
      }),
    );
    assertEquals(res.status, 401);
  },
});
