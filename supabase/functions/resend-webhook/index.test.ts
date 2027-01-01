Deno.env.set("ENV", "production");
Deno.env.delete("ALLOWED_ORIGINS");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { FakeTime } from "jsr:@std/testing@1/time";

import { captureConsole } from "../_shared/tests/capture-console.ts";
import { nowTs, signWebhook } from "../_shared/tests/sign-webhook.ts";
import {
  answerWithStubbedLogs,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/tests/stub-fetch.ts";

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
  Deno.test(`valid signature over ${body} returns 200 ignored instead of failing`, async () => {
    Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
    const ts = nowTs();
    const svixSignature = await svixSign("msg_odd", ts, body);
    const res = await answerTo(
      makeRequest({ svixId: "msg_odd", svixTimestamp: ts, svixSignature, body }),
    );
    assertEquals(res.status, 200);
    assertEquals((await res.json()).data.ignored, true);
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

const RECORD_PATH = "/rest/v1/rpc/record_email_event";
const LOG_PATH = "/rest/v1/rpc/log_event";

async function deliver(event: unknown, answer: FetchRoutes[string]) {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  const body = JSON.stringify(event);
  const svixSignature = await svixSign("msg_record", ts, body);
  let response = new Response();
  let recorded: unknown[] = [];
  let errors: unknown[] = [];
  await captureConsole(() =>
    withStubbedFetch(
      { [RECORD_PATH]: answer, [LOG_PATH]: () => Response.json(null) },
      async (requests, backgroundWork) => {
        response = await handler(
          makeRequest({ svixId: "msg_record", svixTimestamp: ts, svixSignature, body }),
        );
        await backgroundWork();
        const sentTo = (target: string) =>
          requests.filter(({ path }) => path === target).map(({ body }) => JSON.parse(body));
        recorded = sentTo(RECORD_PATH);
        errors = sentTo(LOG_PATH);
      },
    ),
  );
  return { status: response.status, json: await response.json(), recorded, errors, ts };
}

const opened = {
  type: "email.opened",
  created_at: "2026-01-01T00:00:00Z",
  data: { email_id: "e1" },
};

Deno.test("a tracked event is recorded with the time of the provider", async () => {
  const result = await deliver(opened, () => Response.json(true));
  assertEquals(result.status, 200);
  assertEquals(result.json, { data: { recorded: true }, error: null });
  assertEquals(result.recorded, [
    {
      p_svix_id: "msg_record",
      p_email_id: "e1",
      p_event_type: "opened",
      p_occurred_at: opened.created_at,
    },
  ]);
});

Deno.test("the link of a click and the addresses never reach the database", async () => {
  const clicked = {
    ...opened,
    type: "email.clicked",
    data: {
      email_id: "e1",
      to: ["person@example.test"],
      subject: "Confirm your email",
      click: { link: "https://example.com/confirm?token_hash=secret", ipAddress: "10.1.1.1" },
    },
  };
  const { recorded } = await deliver(clicked, () => Response.json(true));
  assertEquals(recorded, [
    {
      p_svix_id: "msg_record",
      p_email_id: "e1",
      p_event_type: "clicked",
      p_occurred_at: opened.created_at,
    },
  ]);
});

Deno.test("an event without its own time takes the time of the signature", async () => {
  const { created_at: _, ...undated } = opened;
  const { recorded, ts } = await deliver(undated, () => Response.json(true));
  const [event] = recorded as Array<{ p_occurred_at: string }>;
  assertEquals(event?.p_occurred_at, new Date(Number(ts) * 1000).toISOString());
});

Deno.test("a repeated event answers 200 and says it was not recorded again", async () => {
  const { status, json } = await deliver(opened, () => Response.json(false));
  assertEquals(status, 200);
  assertEquals(json.data, { recorded: false });
});

for (const type of ["bounced", "complained", "failed", "suppressed"]) {
  const failed = { ...opened, type: `email.${type}`, data: { email_id: "e1", to: ["p@x.test"] } };

  Deno.test(`an email ${type} alerts once, without the address`, async () => {
    const first = await deliver(failed, () => Response.json(true));
    assertEquals([first.status, first.errors.length], [200, 1]);
    assertStringIncludes(JSON.stringify(first.errors), `an email ${type}`);
    assertEquals(JSON.stringify(first.errors).includes("p@x.test"), false);

    const repeated = await deliver(failed, () => Response.json(false));
    assertEquals([repeated.status, repeated.errors], [200, []]);
  });
}

Deno.test("an event that cannot be recorded answers 500, so the provider retries", async () => {
  const failures = [
    () => Response.json({ code: "XX000", message: "down" }, { status: 500 }),
    () => {
      throw new TypeError("connection refused");
    },
  ];
  for (const fail of failures) {
    const { status, json, errors } = await deliver(opened, fail);
    assertEquals(status, 500);
    assertEquals(json.error.code, "event_not_recorded");
    assertEquals(errors.length, 1);
    assertStringIncludes(JSON.stringify(errors), '"type":"opened","svix_id":"msg_record"');
  }
});

Deno.test("an event of a known type that names no email is reported, and not retried", async () => {
  const nameless = { ...opened, type: "email.bounced", data: {} };
  const { status, json, recorded, errors } = await deliver(nameless, () => Response.json(true));
  assertEquals([status, json.data], [200, { recorded: false, ignored: true }]);
  assertEquals([recorded.length, errors.length], [0, 1]);
  assertStringIncludes(JSON.stringify(errors), '"type":"bounced","svix_id":"msg_record"');
});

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
