import { assertEquals } from "jsr:@std/assert@1";

import { nowTs, signWebhook } from "./tests/sign-webhook.ts";
import { verifyWebhook } from "./verify-webhook.ts";

const SECRET = "whsec_" + btoa("test-signing-key-32-bytes-padding!");

const sign = (id: string, ts: string, body: string) => signWebhook(SECRET, id, ts, body);

const verify = (
  { id, timestamp, signature }: Record<"id" | "timestamp" | "signature", string>,
  { body = BODY, secret = SECRET, prefix = "svix" as "svix" | "webhook" } = {},
) => {
  const headers = new Headers({
    "svix-id": id,
    "svix-timestamp": timestamp,
    "svix-signature": signature,
  });
  return verifyWebhook(headers, prefix, body, secret);
};

const BODY = JSON.stringify({ user: { email: "a@b.com" }, email_data: { token_hash: "x" } });

Deno.test("tampered body is rejected", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const sig = await sign(id, ts, BODY);
  const tampered = BODY.replace("a@b.com", "attacker@evil.com");
  const headers = { id, timestamp: ts, signature: sig };
  const result = await verify(headers, { body: tampered });
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("future timestamp (beyond tolerance) is rejected", async () => {
  const id = "msg_1";
  const ts = String(Math.floor(Date.now() / 1000) + 6 * 60);
  const headers = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verify(headers);
  assertEquals(result, { valid: false, reason: "timestamp_out_of_tolerance" });
});

Deno.test("empty secret is rejected (fails closed)", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const headers = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verify(headers, { secret: "" });
  assertEquals(result, { valid: false, reason: "missing_secret" });
});

Deno.test("multiple space-separated signatures: matches if any is valid", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const valid = await sign(id, ts, BODY);
  const bogus = "v1," + btoa("bogus-signature-bytes-padding-here!!");
  const headers = { id, timestamp: ts, signature: `${bogus} ${valid}` };
  assertEquals(await verify(headers), { valid: true, id, sentAtSeconds: Number(ts) });
});

Deno.test("non-v1 signature version is ignored", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const valid = await sign(id, ts, BODY);
  const v2Only = valid.replace("v1,", "v2,");
  const headers = { id, timestamp: ts, signature: v2Only };
  const result = await verify(headers);
  assertEquals(result, { valid: false, reason: "signature_mismatch" });
});

Deno.test("an undecodable secret is rejected and nothing about it is logged", async () => {
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  const original = { ...console };
  const logged: unknown[] = [];
  for (const method of methods) console[method] = (...args: unknown[]) => logged.push(args);

  try {
    const result = await verify(
      { id: "msg_1", timestamp: nowTs(), signature: "v1,x" },
      { secret: "whsec_%not-base64%" },
    );
    assertEquals(result, { valid: false, reason: "secret_decode_failed" });
  } finally {
    for (const method of methods) console[method] = original[method];
  }

  assertEquals(logged, []);
});

Deno.test("the headers of another provider do not count", async () => {
  const id = "msg_1";
  const ts = nowTs();
  const headers = { id, timestamp: ts, signature: await sign(id, ts, BODY) };
  const result = await verify(headers, { prefix: "webhook" });
  assertEquals(result, { valid: false, reason: "missing_headers" });
});
