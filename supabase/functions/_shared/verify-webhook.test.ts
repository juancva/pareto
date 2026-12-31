import { assertEquals } from "jsr:@std/assert@1";

import { verifyWebhook, type WebhookHeaders } from "./verify-webhook.ts";

const SECRET = "whsec_" + btoa("test-signing-key-32-bytes-padding!");

async function sign(id: string, ts: string, body: string): Promise<string> {
  const base64Secret = SECRET.slice("whsec_".length);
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

Deno.test("tampered body is rejected", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const sig = await sign(id, ts, BODY);
  const tampered = BODY.replace("a@b.com", "attacker@evil.com");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: sig };
  const result = await verifyWebhook(tampered, headers, SECRET);
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("future timestamp (beyond tolerance) is rejected", async () => {
  const id = "msg_1";
  const ts = String(Math.floor(Date.now() / 1000) + 6 * 60);
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verifyWebhook(BODY, headers, SECRET);
  assertEquals(result, { valid: false, reason: "timestamp_out_of_tolerance" });
});

Deno.test("empty secret is rejected (fails closed)", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const headers: WebhookHeaders = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verifyWebhook(BODY, headers, "");
  assertEquals(result, { valid: false, reason: "missing_secret" });
});

Deno.test("multiple space-separated signatures: matches if any is valid", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const valid = await sign(id, ts, BODY);
  const bogus = "v1," + btoa("bogus-signature-bytes-padding-here!!");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: `${bogus} ${valid}` };
  assertEquals(await verifyWebhook(BODY, headers, SECRET), { valid: true });
});

Deno.test("non-v1 signature version is ignored", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const valid = await sign(id, ts, BODY);
  const v2Only = valid.replace("v1,", "v2,");
  const headers: WebhookHeaders = { id, timestamp: ts, signature: v2Only };
  const result = await verifyWebhook(BODY, headers, SECRET);
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("an undecodable secret is rejected and nothing about it is logged", async () => {
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  const original = { ...console };
  const logged: unknown[] = [];
  for (const method of methods) console[method] = (...args: unknown[]) => logged.push(args);

  try {
    const result = await verifyWebhook(
      BODY,
      { id: "msg_1", timestamp: nowTs(), signature: "v1,x" },
      "whsec_%not-base64%",
    );
    assertEquals(result, { valid: false, reason: "secret_decode_failed" });
  } finally {
    for (const method of methods) console[method] = original[method];
  }

  assertEquals(logged, []);
});
