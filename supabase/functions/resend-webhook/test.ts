/**
 * P0 deploy gate: Resend webhook signature verification + guard ordering.
 *
 * Runtime: Deno (the function's real runtime). Run:
 *   deno test --allow-env --allow-net supabase/functions/resend-webhook/test.ts
 * or via the root script: `pnpm test:functions`.
 *
 * Scope: the security-critical rejection paths and the positive signature path,
 * all WITHOUT a database. The valid-signature case uses an UNKNOWN event type so
 * the handler acknowledges (200, ignored) BEFORE reaching record_email_event, so
 * no live DB / service-role is needed. The DB-backed paths (record a row,
 * out-of-order precedence) are covered by the C0 RPC integration tests, not here.
 *
 * Why this is a gate and not just a unit test: a webhook endpoint that accepts an
 * unsigned or replayed payload is an open data sink. Each case below maps to a
 * guard whose failure would silently weaken that boundary.
 */

// Env MUST be set before importing index.ts: _shared/supabase-client.ts validates
// SUPABASE_* at module load, and RESEND_WEBHOOK_TEST suppresses the top-level
// Deno.serve (which would otherwise keep the test process alive). Dynamic import
// runs after these assignments (static imports would hoist above them).
Deno.env.set("RESEND_WEBHOOK_TEST", "1");
Deno.env.set("ENV", "development"); // _shared/cors.ts requires ALLOWED_ORIGINS unless ENV=development
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

const { handler } = await import("./index.ts");

// A real whsec_<base64> secret: the HMAC key is the base64-decoded bytes.
const SECRET = "whsec_" + btoa("test-signing-key-32-bytes-padding!");

/** Sign exactly as the handler verifies: HMAC-SHA256 over `${id}.${ts}.${body}`. */
async function svixSign(svixId: string, ts: string, body: string): Promise<string> {
  const base64Secret = SECRET.slice("whsec_".length);
  const keyBytes = Uint8Array.from(atob(base64Secret), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${svixId}.${ts}.${body}`)),
  );
  return "v1," + btoa(String.fromCharCode(...mac));
}

interface ReqOpts {
  method?: string;
  ip?: string | null;
  svixId?: string;
  svixTimestamp?: string;
  svixSignature?: string;
  body?: string;
}

function makeRequest(opts: ReqOpts): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (opts.ip) headers.set("x-forwarded-for", opts.ip);
  if (opts.svixId) headers.set("svix-id", opts.svixId);
  if (opts.svixTimestamp) headers.set("svix-timestamp", opts.svixTimestamp);
  if (opts.svixSignature) headers.set("svix-signature", opts.svixSignature);
  return new Request("http://localhost/functions/v1/resend-webhook", {
    method: opts.method ?? "POST",
    headers,
    body: opts.body,
  });
}

function nowTs(): string {
  return String(Math.floor(Date.now() / 1000));
}

// Each test uses a distinct source IP so the in-memory rate limiter (60/min/IP)
// never couples cases.

Deno.test("OPTIONS preflight returns 200", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const res = await handler(makeRequest({ method: "OPTIONS", ip: "10.0.0.1" }));
  assertEquals(res.status, 200);
});

Deno.test("non-POST method returns 405", async () => {
  const res = await handler(makeRequest({ method: "GET", ip: "10.0.0.2" }));
  assertEquals(res.status, 405);
});

Deno.test("missing client IP header returns 400 (fail closed)", async () => {
  const res = await handler(makeRequest({ ip: null, body: "{}" }));
  assertEquals(res.status, 400);
});

Deno.test("unset webhook secret returns 500 (refuse to process unverifiable)", async () => {
  const saved = Deno.env.get("RESEND_WEBHOOK_SECRET");
  Deno.env.delete("RESEND_WEBHOOK_SECRET");
  try {
    const res = await handler(makeRequest({ ip: "10.0.0.3", body: "{}" }));
    assertEquals(res.status, 500);
  } finally {
    if (saved) Deno.env.set("RESEND_WEBHOOK_SECRET", saved);
  }
});

Deno.test("missing Svix headers returns 401", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const res = await handler(makeRequest({ ip: "10.0.0.4", body: "{}" }));
  assertEquals(res.status, 401);
});

Deno.test("stale timestamp (outside replay window) returns 401", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const body = JSON.stringify({ type: "email.delivered", data: { email_id: "e1" } });
  const staleTs = String(Math.floor(Date.now() / 1000) - 400); // > 300s window
  const sig = await svixSign("msg_stale", staleTs, body);
  const res = await handler(
    makeRequest({
      ip: "10.0.0.5",
      svixId: "msg_stale",
      svixTimestamp: staleTs,
      svixSignature: sig,
      body,
    }),
  );
  assertEquals(res.status, 401);
});

Deno.test("tampered signature returns 401", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  const body = JSON.stringify({ type: "email.delivered", data: { email_id: "e1" } });
  const sig = await svixSign("msg_tamper", ts, body);
  // Sign one body, deliver a different one: the HMAC no longer matches.
  const tamperedBody = JSON.stringify({ type: "email.delivered", data: { email_id: "EVIL" } });
  const res = await handler(
    makeRequest({
      ip: "10.0.0.6",
      svixId: "msg_tamper",
      svixTimestamp: ts,
      svixSignature: sig,
      body: tamperedBody,
    }),
  );
  assertEquals(res.status, 401);
});

Deno.test("valid signature, unknown event type returns 200 ignored (no DB)", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  // Unknown type -> the handler acknowledges and returns BEFORE record_email_event,
  // proving signature verification passes without touching the database.
  const body = JSON.stringify({ type: "email.not_tracked", data: { email_id: "e1" } });
  const sig = await svixSign("msg_ok", ts, body);
  const res = await handler(
    makeRequest({
      ip: "10.0.0.7",
      svixId: "msg_ok",
      svixTimestamp: ts,
      svixSignature: sig,
      body,
    }),
  );
  assertEquals(res.status, 200);
  const json = await res.json();
  assertEquals(json.error, null);
  assertEquals(json.data.ignored, true);
});
