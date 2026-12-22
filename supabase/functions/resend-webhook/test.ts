Deno.env.set("RESEND_WEBHOOK_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

const { handler } = await import("./index.ts");

const SECRET = "whsec_" + btoa("test-signing-key-32-bytes-padding!");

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
  if (opts.ip) headers.set("cf-connecting-ip", opts.ip);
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
  const staleTs = String(Math.floor(Date.now() / 1000) - 400);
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

Deno.test("signature guesses use up the caller's rate limit", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const guess = () =>
    handler(
      makeRequest({
        ip: "10.0.0.8",
        svixId: "msg_guess",
        svixTimestamp: nowTs(),
        svixSignature: "v1," + btoa("wrong"),
        body: "{}",
      }),
    );

  const statuses: number[] = [];
  for (let i = 0; i < 61; i++) statuses.push((await guess()).status);

  assertEquals(new Set(statuses.slice(0, 60)), new Set([401]));
  assertEquals(statuses[60], 429);
});

Deno.test("the signature is checked over the raw bytes, not over re-serialized JSON", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  const body = '{ "type": "email.not_tracked",\n  "data": { "email_id": "e1" } }';
  const res = await handler(
    makeRequest({
      ip: "10.0.0.9",
      svixId: "msg_raw",
      svixTimestamp: ts,
      svixSignature: await svixSign("msg_raw", ts, body),
      body,
    }),
  );
  assertEquals(res.status, 200);
});
