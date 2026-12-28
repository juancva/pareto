Deno.env.set("RESEND_WEBHOOK_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { FakeTime } from "jsr:@std/testing@1/time";

import { captureConsole } from "../_shared/capture-console.ts";
import {
  answerWithStubbedLogs,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");
const answerTo = async (req: Request) => (await answerWithStubbedLogs(handler, req)).response;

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
  const res = await answerTo(makeRequest({ ip: null, body: "{}" }));
  assertEquals(res.status, 400);
});

Deno.test("unset webhook secret returns 500 (refuse to process unverifiable)", async () => {
  const saved = Deno.env.get("RESEND_WEBHOOK_SECRET");
  Deno.env.delete("RESEND_WEBHOOK_SECRET");
  try {
    const res = await answerTo(makeRequest({ ip: "10.0.0.3", body: "{}" }));
    assertEquals(res.status, 500);
  } finally {
    if (saved) Deno.env.set("RESEND_WEBHOOK_SECRET", saved);
  }
});

Deno.test("missing Svix headers returns 401", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const res = await answerTo(makeRequest({ ip: "10.0.0.4", body: "{}" }));
  assertEquals(res.status, 401);
});

Deno.test("stale timestamp (outside replay window) returns 401", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const body = JSON.stringify({ type: "email.delivered", data: { email_id: "e1" } });
  const staleTs = String(Math.floor(Date.now() / 1000) - 400);
  const sig = await svixSign("msg_stale", staleTs, body);
  const res = await answerTo(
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
  const res = await answerTo(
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
  const res = await answerTo(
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

for (const body of ["null", "[]", '"text"', '{"type":"email.sent","data":null}']) {
  Deno.test(`valid signature over ${body} returns 200 ignored instead of failing`, async () => {
    Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
    const ts = nowTs();
    const svixSignature = await svixSign("msg_odd", ts, body);
    const res = await answerTo(
      makeRequest({ ip: "10.0.0.88", svixId: "msg_odd", svixTimestamp: ts, svixSignature, body }),
    );
    assertEquals(res.status, 200);
    assertEquals((await res.json()).data.ignored, true);
  });
}

Deno.test("signature guesses use up the caller's rate limit", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const guess = () =>
    answerTo(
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
  const res = await answerTo(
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

const RECORD_PATH = "/rest/v1/rpc/record_email_event";
const LOG_PATH = "/rest/v1/rpc/log_event";

async function deliver(ip: string, event: unknown, answer: FetchRoutes[string]) {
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
          makeRequest({ ip, svixId: "msg_record", svixTimestamp: ts, svixSignature, body }),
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
  const result = await deliver("10.0.1.1", opened, () => Response.json(true));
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
  const { recorded } = await deliver("10.0.1.6", clicked, () => Response.json(true));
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
  const { recorded, ts } = await deliver("10.0.1.2", undated, () => Response.json(true));
  const [event] = recorded as Array<{ p_occurred_at: string }>;
  assertEquals(event?.p_occurred_at, new Date(Number(ts) * 1000).toISOString());
});

Deno.test("a repeated event answers 200 and says it was not recorded again", async () => {
  const { status, json } = await deliver("10.0.1.3", opened, () => Response.json(false));
  assertEquals(status, 200);
  assertEquals(json.data, { recorded: false });
});

Deno.test("an event that cannot be recorded answers 500, so the provider retries", async () => {
  const failures = [
    () => Response.json({ code: "XX000", message: "down" }, { status: 500 }),
    () => {
      throw new TypeError("connection refused");
    },
  ];
  for (const fail of failures) {
    const { status, json, errors } = await deliver("10.0.1.4", opened, fail);
    assertEquals(status, 500);
    assertEquals(json.error.code, "DB_001");
    assertEquals(errors.length, 1);
    assertStringIncludes(JSON.stringify(errors), '"type":"opened","svix_id":"msg_record"');
  }
});

Deno.test("a signed body that is not JSON answers 400", async () => {
  Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
  const ts = nowTs();
  const res = await answerTo(
    makeRequest({
      ip: "10.0.1.5",
      svixId: "msg_text",
      svixTimestamp: ts,
      svixSignature: await svixSign("msg_text", ts, "not json"),
      body: "not json",
    }),
  );
  assertEquals(res.status, 400);
});

async function refusal(ip: string, secret: string, overrides: ReqOpts = {}) {
  Deno.env.set("RESEND_WEBHOOK_SECRET", secret);
  const ts = overrides.svixTimestamp ?? nowTs();
  const res = await answerTo(
    makeRequest({
      ip,
      svixId: "msg_refused",
      svixTimestamp: ts,
      svixSignature: await svixSign("msg_refused", ts, "{}"),
      body: "{}",
      ...overrides,
    }),
  );
  return [res.status, (await res.json()).error?.message];
}

Deno.test("each refusal says what is wrong with the request, never with the secret", async () => {
  const stale = String(Number(nowTs()) - 301);
  const refusals: Array<[string, ReqOpts, string]> = [
    [SECRET, { svixId: undefined }, "Missing Svix signature headers"],
    [SECRET, { svixTimestamp: "soon" }, "Invalid Svix timestamp"],
    [SECRET, { svixTimestamp: stale }, "Webhook timestamp outside tolerance"],
    [SECRET, { svixSignature: "v1,x" }, "Signature verification failed"],
    ["whsec_%not-base64%", {}, "Signature verification failed"],
  ];
  for (const [secret, overrides, message] of refusals) {
    assertEquals(await refusal("10.0.2.1", secret, overrides), [401, message]);
  }
});

Deno.test("accepts the secret with or without whsec_, and no other prefix", async () => {
  const bare = SECRET.slice("whsec_".length);
  assertEquals((await refusal("10.0.2.2", SECRET))[0], 200);
  assertEquals((await refusal("10.0.2.2", bare))[0], 200);
  assertEquals((await refusal("10.0.2.2", `v1,${SECRET}`))[0], 401);
});

Deno.test(
  "a webhook that never verifies is recorded once a minute, not once a request",
  async () => {
    using time = new FakeTime(Date.now() + 120_000);
    Deno.env.set("RESEND_WEBHOOK_SECRET", SECRET);
    const recordedFor = async () =>
      (await answerWithStubbedLogs(handler, makeRequest({ ip: "10.0.3.1", body: "{}" }))).logs
        .length;
    assertEquals([await recordedFor(), await recordedFor()], [1, 0]);
    time.tick(61_000);
    assertEquals(await recordedFor(), 1);
  },
);
