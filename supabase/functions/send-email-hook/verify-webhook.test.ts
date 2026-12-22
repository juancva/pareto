import { assertEquals } from "jsr:@std/assert@1";

import { verifyStandardWebhook, type WebhookHeaders } from "./verify-webhook.ts";

const SECRET = "v1,whsec_" + btoa("test-signing-key-32-bytes-padding!");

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

const BODY = JSON.stringify({ user: { email: "a@b.com" }, email_data: { token_hash: "x" } });

Deno.test("valid signature passes", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  assertEquals(await verifyStandardWebhook(BODY, headers, SECRET), { valid: true });
});

Deno.test("tampered body is rejected", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const sig = await sign(id, ts, BODY);
  const tampered = BODY.replace("a@b.com", "attacker@evil.com");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: sig };
  const result = await verifyStandardWebhook(tampered, headers, SECRET);
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("expired timestamp (older than tolerance) is rejected", async () => {
  const id = "msg_1";
  const ts = String(Math.floor(Date.now() / 1000) - 6 * 60);
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verifyStandardWebhook(BODY, headers, SECRET);
  assertEquals(result, { valid: false, reason: "timestamp_out_of_tolerance" });
});

Deno.test("future timestamp (beyond tolerance) is rejected", async () => {
  const id = "msg_1";
  const ts = String(Math.floor(Date.now() / 1000) + 6 * 60);
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verifyStandardWebhook(BODY, headers, SECRET);
  assertEquals(result, { valid: false, reason: "timestamp_out_of_tolerance" });
});

Deno.test("non-numeric timestamp is rejected", async () => {
  const id = "msg_1";
  const headers: WebhookHeaders = {
    id,
    timestamp: "not-a-number",
    signature: await sign(id, "not-a-number", BODY),
  };
  const result = await verifyStandardWebhook(BODY, headers, SECRET);
  assertEquals(result, { valid: false, reason: "invalid_timestamp" });
});

Deno.test("missing headers are rejected", async () => {
  const result = await verifyStandardWebhook(
    BODY,
    {
      id: null,
      timestamp: null,
      signature: null,
    },
    SECRET,
  );
  assertEquals(result, { valid: false, reason: "missing_headers" });
});

Deno.test("missing one header (signature) is rejected", async () => {
  const result = await verifyStandardWebhook(
    BODY,
    {
      id: "msg_1",
      timestamp: nowTs(),
      signature: null,
    },
    SECRET,
  );
  assertEquals(result, { valid: false, reason: "missing_headers" });
});

Deno.test("wrong secret is rejected", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const sig = await sign(id, ts, BODY);
  const otherSecret = "v1,whsec_" + btoa("a-totally-different-signing-key!!");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: sig };
  const result = await verifyStandardWebhook(BODY, headers, otherSecret);
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("empty secret is rejected (fails closed)", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verifyStandardWebhook(BODY, headers, "");
  assertEquals(result, { valid: false, reason: "missing_secret" });
});

Deno.test("bare whsec_ prefix (no v1,) also verifies", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const bareSecret = SECRET.slice("v1,".length);
  assertEquals(await verifyStandardWebhook(BODY, headers, bareSecret), { valid: true });
});

Deno.test("multiple space-separated signatures: matches if any is valid", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const valid = await sign(id, ts, BODY);
  const bogus = "v1," + btoa("bogus-signature-bytes-padding-here!!");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: `${bogus} ${valid}` };
  assertEquals(await verifyStandardWebhook(BODY, headers, SECRET), { valid: true });
});

Deno.test("non-v1 signature version is ignored", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const valid = await sign(id, ts, BODY);
  const v2Only = valid.replace("v1,", "v2,");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: v2Only };
  const result = await verifyStandardWebhook(BODY, headers, SECRET);
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("an undecodable secret is rejected and nothing about it is logged", async () => {
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  const originals = methods.map((method) => console[method]);
  const logged: unknown[] = [];
  for (const method of methods) console[method] = (...args: unknown[]) => logged.push(args);

  try {
    const result = await verifyStandardWebhook(
      BODY,
      { id: "msg_1", timestamp: nowTs(), signature: "v1,x" },
      "v1,whsec_%not-base64%",
    );
    assertEquals(result, { valid: false, reason: "secret_decode_failed" });
  } finally {
    methods.forEach((method, index) => (console[method] = originals[index]));
  }

  assertEquals(logged, []);
});
