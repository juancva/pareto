/**
 * P0 deploy gate: send-email-hook guard ordering (method, body cap, signature,
 * payload validation). These are the boundaries whose failure would let the hook
 * send arbitrary email or fail silently. The happy-path (render + transport) is
 * NOT covered here because it needs getBrand() (a live service-role DB call) and
 * a transport; that path is exercised by the B5 smoke test against local Supabase.
 *
 * Runtime: Deno. Run:
 *   deno test --allow-env --allow-net supabase/functions/send-email-hook/index.test.ts
 *
 * Env is set before importing index.ts: _shared/supabase-client.ts validates
 * SUPABASE_* at module load, and SEND_EMAIL_HOOK_TEST suppresses Deno.serve so
 * the test process can exit. Dynamic import runs after these assignments.
 */
Deno.env.set("SEND_EMAIL_HOOK_TEST", "1");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

const SECRET = "v1,whsec_" + btoa("test-signing-key-32-bytes-padding!");
Deno.env.set("SEND_EMAIL_HOOK_SECRET", SECRET);

import { assertEquals } from "jsr:@std/assert@1";

const { handler } = await import("./index.ts");

async function sign(id: string, ts: string, body: string): Promise<string> {
  const base64Secret = SECRET.slice("v1,whsec_".length);
  const keyBytes = Uint8Array.from(atob(base64Secret), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)),
  );
  return "v1," + btoa(String.fromCharCode(...mac));
}

function nowTs(): string {
  return String(Math.floor(Date.now() / 1000));
}

/** Build a POST Request with signed headers for the given body. */
async function signedRequest(body: string, id = "msg_" + Math.random()): Promise<Request> {
  const ts = nowTs();
  return new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: {
      "webhook-id": id,
      "webhook-timestamp": ts,
      "webhook-signature": await sign(id, ts, body),
      "Content-Type": "application/json",
    },
    body,
  });
}

Deno.test("non-POST returns 405", async () => {
  const res = await handler(new Request("http://localhost/send-email-hook", { method: "GET" }));
  assertEquals(res.status, 405);
});

Deno.test("oversized body returns 413 (cap before parse)", async () => {
  const huge = "x".repeat(40_000);
  const req = new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: huge,
  });
  const res = await handler(req);
  assertEquals(res.status, 413);
});

Deno.test("missing signature headers returns 401", async () => {
  const body = JSON.stringify({ user: { email: "a@b.com" }, email_data: {} });
  const req = new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const res = await handler(req);
  assertEquals(res.status, 401);
});

Deno.test("tampered body returns 401 (signature over raw body)", async () => {
  const body = JSON.stringify({
    user: { email: "a@b.com" },
    email_data: { token_hash: "th", email_action_type: "signup", site_url: "http://x" },
  });
  const req = await signedRequest(body);
  // Tamper after signing by building a new request with a different body but
  // copying the signature headers.
  const tampered = new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: req.headers,
    body: body.replace("a@b.com", "evil@b.com"),
  });
  const res = await handler(tampered);
  assertEquals(res.status, 401);
});

Deno.test("valid signature but invalid JSON returns 400", async () => {
  const body = "{not json";
  const req = await signedRequest(body);
  const res = await handler(req);
  assertEquals(res.status, 400);
});

Deno.test("valid signature but missing token_hash returns 400", async () => {
  const body = JSON.stringify({
    user: { email: "a@b.com" },
    email_data: { email_action_type: "signup", site_url: "http://x" },
  });
  const req = await signedRequest(body);
  const res = await handler(req);
  assertEquals(res.status, 400);
});

Deno.test("valid signature but missing user email returns 400", async () => {
  const body = JSON.stringify({
    user: {},
    email_data: { token_hash: "th", email_action_type: "signup" },
  });
  const req = await signedRequest(body);
  const res = await handler(req);
  assertEquals(res.status, 400);
});

// Bug 1 (DEBT-018): an email_change confirmation must reach the NEW mailbox to prove
// the user controls it (double_confirm_changes=false). If GoTrue omits new_email we
// fail-closed with a 400 instead of silently sending the confirm link to the OLD
// address. This guard runs before getBrand/transport, so it needs no live DB.
Deno.test("email_change without new_email returns 400 (fail-closed)", async () => {
  const body = JSON.stringify({
    user: { email: "old@b.com" },
    email_data: {
      token_hash: "th-old",
      token_hash_new: "th-new",
      email_action_type: "email_change",
      site_url: "http://x",
    },
  });
  const req = await signedRequest(body);
  const res = await handler(req);
  assertEquals(res.status, 400);
});
