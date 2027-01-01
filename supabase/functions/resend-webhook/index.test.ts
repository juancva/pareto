Deno.env.set("ENV", "production");
Deno.env.delete("ALLOWED_ORIGINS");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { FakeTime } from "jsr:@std/testing@1/time";

import { captureConsole } from "../_shared/tests/capture-console.ts";
import { nowTs, signWebhook } from "../_shared/tests/sign-webhook.ts";
import { answerWithStubbedLogs, withStubbedFetch } from "../_shared/tests/stub-fetch.ts";

const { handler } = await import("./index.ts");
const answerTo = async (req: Request) => (await answerWithStubbedLogs(handler, req)).response;

const SECRET = "whsec_" + btoa("test-signing-key-32-bytes-padding!");

const svixSign = (id: string, ts: string, body: string) => signWebhook(SECRET, id, ts, body);

interface ReqOpts {
  method?: string;
  svixId?: string;
  svixTimestamp?: string;
  svixSignature?: string;
  body?: string;
}

function makeRequest(opts: ReqOpts): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (opts.svixId) headers.set("svix-id", opts.svixId);
  if (opts.svixTimestamp) headers.set("svix-timestamp", opts.svixTimestamp);
  if (opts.svixSignature) headers.set("svix-signature", opts.svixSignature);
  return new Request("http://localhost/functions/v1/resend-webhook", {
    method: opts.method ?? "POST",
    headers,
    body: opts.body,
  });
}

Deno.test("only POST is accepted", async () => {
  for (const method of ["GET", "OPTIONS"]) {
    assertEquals((await handler(makeRequest({ method }))).status, 405);
  }
});

Deno.test("an oversized body is refused before its signature is checked", async () => {
  const res = await handler(makeRequest({ body: "x".repeat(64_001) }));
  assertEquals(res.status, 413);
});

for (const body of ["null", "[]", '"text"', '{"type":"email.sent","data":null}']) {
  Deno.test(`valid signature over ${body} answers 200 instead of failing`, async () => {
    Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
    const ts = nowTs();
    const svixSignature = await svixSign("msg_odd", ts, body);
    const res = await answerTo(
      makeRequest({ svixId: "msg_odd", svixTimestamp: ts, svixSignature, body }),
    );
    assertEquals(res.status, 200);
    assertEquals((await res.json()).data.alerted, false);
  });
}

Deno.test("the signature is checked over the raw bytes, not over re-serialized JSON", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  const body = '{ "type": "email.not_tracked",\n  "data": { "email_id": "e1" } }';
  const res = await answerTo(
    makeRequest({
      svixId: "msg_raw",
      svixTimestamp: ts,
      svixSignature: await svixSign("msg_raw", ts, body),
      body,
    }),
  );
  assertEquals(res.status, 200);
});

async function deliver(event: unknown, postHogAnswers?: () => Response) {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  if (postHogAnswers) Deno.env.set("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  const ts = nowTs();
  const body = JSON.stringify(event);
  const svixSignature = await svixSign("msg_1", ts, body);
  const request = makeRequest({ svixId: "msg_1", svixTimestamp: ts, svixSignature, body });
  let status = 0;
  let alerts: string[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch(
      { "/batch/": postHogAnswers ?? (() => Response.json({})) },
      async (requests) => {
        status = (await handler(request)).status;
        alerts = requests.filter(({ path }) => path === "/batch/").map(({ body }) => body);
      },
    ),
  );
  Deno.env.delete("NEXT_PUBLIC_POSTHOG_KEY");
  return { status, alerts, logged };
}

const ADDRESS = ["person", "x.test"].join("@");
const accepted = () => Response.json({ status: 1 });
const eventOf = (type: string) => ({
  type: `email.${type}`,
  data: { email_id: "e1", to: [ADDRESS] },
});

for (const type of ["bounced", "complained", "failed", "suppressed"]) {
  Deno.test(`an email ${type} tells a person, without the address`, async () => {
    const { status, alerts, logged } = await deliver(eventOf(type), accepted);
    assertEquals([status, alerts.length], [200, 1]);
    assertStringIncludes(logged, '"email_id":"e1","svix_id":"msg_1"');
    assertEquals((logged + alerts[0]).includes(ADDRESS), false);
  });
}

Deno.test("an event that needs nobody is not an alert", async () => {
  const { status, alerts, logged } = await deliver(eventOf("delivered"), accepted);
  assertEquals([status, alerts, logged], [200, [], ""]);
});

Deno.test(
  "an alert that PostHog refuses answers 500, so Resend sends the event again",
  async () => {
    const refuse = () => Response.json({ type: "authentication_error" }, { status: 401 });
    assertEquals((await deliver(eventOf("bounced"), refuse)).status, 500);
  },
);

Deno.test(
  "without a PostHog key the failure is in the log, and Resend does not retry",
  async () => {
    const { status, alerts, logged } = await deliver(eventOf("bounced"));
    assertEquals([status, alerts], [200, []]);
    assertStringIncludes(logged, "an email bounced");
  },
);

Deno.test("a signed body that is not JSON answers 400", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  const res = await answerTo(
    makeRequest({
      svixId: "msg_text",
      svixTimestamp: ts,
      svixSignature: await svixSign("msg_text", ts, "not json"),
      body: "not json",
    }),
  );
  assertEquals(res.status, 400);
});

async function refusal(secret: string, overrides: ReqOpts = {}) {
  Deno.env.set("RESEND_WEBHOOK_SECRET", secret);
  const ts = overrides.svixTimestamp ?? nowTs();
  const { response, logs } = await answerWithStubbedLogs(
    handler,
    makeRequest({
      svixId: "msg_refused",
      svixTimestamp: ts,
      svixSignature: await svixSign("msg_refused", ts, "{}"),
      body: "{}",
      ...overrides,
    }),
  );
  return [response.status, (await response.json()).error?.message, JSON.stringify(logs)];
}

Deno.test("every refusal answers the same, and only the System Log says why", async () => {
  const stale = String(Number(nowTs()) - 301);
  const refusals: Array<[string, ReqOpts, string]> = [
    ["", {}, "missing_secret"],
    [SECRET, { svixId: undefined }, "missing_headers"],
    [SECRET, { svixTimestamp: "soon" }, "invalid_timestamp"],
    [SECRET, { svixTimestamp: stale }, "timestamp_out_of_tolerance"],
    [SECRET, { svixSignature: "v1,x" }, "signature_mismatch"],
    ["whsec_%not-base64%", {}, "secret_decode_failed"],
  ];
  for (const [secret, overrides, reason] of refusals) {
    const [status, message, logged] = await refusal(secret, overrides);
    assertEquals([status, message], [401, "Invalid signature"]);
    assertStringIncludes(String(logged), reason);
  }
});

Deno.test("accepts the secret with or without whsec_, and no other prefix", async () => {
  const bare = SECRET.slice("whsec_".length);
  assertEquals((await refusal(SECRET))[0], 200);
  assertEquals((await refusal(bare))[0], 200);
  assertEquals((await refusal(`v1,${SECRET}`))[0], 401);
});

Deno.test(
  "a webhook that never verifies is recorded once a minute, not once a request",
  async () => {
    using time = new FakeTime(Date.now() + 120_000);
    Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
    const recordedFor = async () =>
      (await answerWithStubbedLogs(handler, makeRequest({ body: "{}" }))).logs.length;
    assertEquals([await recordedFor(), await recordedFor()], [1, 0]);
    time.tick(61_000);
    assertEquals(await recordedFor(), 1);
  },
);
