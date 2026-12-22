Deno.env.set("SEND_WELCOME_EMAIL_TEST", "1");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "../_shared/capture-console.ts";
import { type CapturedRequest, type FetchRoutes, withStubbedFetch } from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SECRET = "v1,whsec_" + btoa("test-signing-key-32-bytes-padding!");
const USER_PATH = `/auth/v1/admin/users/${USER_ID}`;

const healthyRoutes: FetchRoutes = {
  [USER_PATH]: () =>
    Response.json({
      id: USER_ID,
      email: "sarah@example.com",
      user_metadata: { full_name: "Sarah" },
    }),
  "/rest/v1/rpc/has_welcome_email": () => Response.json(false),
  "/rest/v1/rpc/get_notification_flag": () => Response.json(true),
  "/rest/v1/rpc/get_public_app_settings": () => Response.json([{ key: "app_name", value: "Acme" }]),
  "/rest/v1/rpc/log_email": () => new Response(null, { status: 204 }),
  "/emails": () => Response.json({ id: "email_1" }),
};

async function signature(id: string, timestamp: string, body: string, secret: string) {
  const keyBytes = Uint8Array.from(atob(secret.slice("v1,whsec_".length)), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const content = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, content));
  return `v1,${btoa(String.fromCharCode(...mac))}`;
}

async function signedRequest(
  payload: unknown,
  { secret = SECRET, ageSeconds = 0 } = {},
): Promise<Request> {
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000) - ageSeconds);
  return new Request("http://localhost/send-welcome-email", {
    method: "POST",
    headers: {
      "webhook-id": "msg_1",
      "webhook-timestamp": timestamp,
      "webhook-signature": await signature("msg_1", timestamp, body, secret),
    },
    body,
  });
}

async function call(request: Request, routes: FetchRoutes = {}) {
  Deno.env.set("SEND_EMAIL_HOOK_SECRET", SECRET);
  Deno.env.set("ENV", "production");
  Deno.env.set("RESEND_API_KEY", "test-resend-key");
  Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.com");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");
  let response = new Response();
  let requests: CapturedRequest[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
      response = await handler(request);
      requests = captured;
    }),
  );
  const emails = requests
    .filter(({ path }) => path === "/emails")
    .map(({ body }) => JSON.parse(body));
  return { status: response.status, body: await response.json(), requests, emails, logged };
}

Deno.test("sends to the address of the user id, never to one in the request", async () => {
  const { status, body, emails, logged } = await call(
    await signedRequest({ user_id: USER_ID, email: "attacker@example.net", to: "x@example.net" }),
  );
  assertEquals(status, 200);
  assertEquals(body, { data: { sent: true }, error: null });
  assertEquals(emails.length, 1);
  assertEquals(emails[0].to, ["sarah@example.com"]);
  assertEquals(emails[0].subject, "Welcome to Acme");
  assertStringIncludes(emails[0].html, "Sarah");
  assertEquals(logged.includes("example.com"), false);
});

Deno.test("records the email against the user", async () => {
  const { requests } = await call(await signedRequest({ user_id: USER_ID }));
  const records = requests.filter(({ path }) => path === "/rest/v1/rpc/log_email");
  assertEquals(records.length, 1);
  const record = JSON.parse(records[0].body);
  assertEquals([record.p_template, record.p_user_id], ["welcome", USER_ID]);
});

const payload = { user_id: USER_ID };
const untrusted: Record<string, () => Promise<Request> | Request> = {
  "no signature": () =>
    new Request("http://localhost", { method: "POST", body: JSON.stringify(payload) }),
  "a user session instead of a signature": () =>
    new Request("http://localhost", {
      method: "POST",
      headers: { Authorization: "Bearer some-user-jwt" },
      body: JSON.stringify(payload),
    }),
  "a signature made with another secret": () =>
    signedRequest(payload, { secret: "v1,whsec_" + btoa("another-key-another-key-another!") }),
  "a signature older than five minutes": () => signedRequest(payload, { ageSeconds: 301 }),
  "a body changed after signing": async () => {
    const signed = await signedRequest(payload);
    return new Request("http://localhost", {
      method: "POST",
      headers: signed.headers,
      body: JSON.stringify({ user_id: "22222222-2222-4222-8222-222222222222" }),
    });
  },
};

for (const [name, build] of Object.entries(untrusted)) {
  Deno.test(`rejects ${name} before touching the database`, async () => {
    const { status, requests } = await call(await build());
    assertEquals(status, 401);
    assertEquals(requests.length, 0);
  });
}

Deno.test("rejects every caller while the secret is not set", async () => {
  const request = await signedRequest(payload);
  Deno.env.delete("SEND_EMAIL_HOOK_SECRET");
  await captureConsole(async () => assertEquals((await handler(request)).status, 401));
});

Deno.test("a signed auth hook payload is not a welcome request", async () => {
  const hookPayload = { user: { id: USER_ID, email: "sarah@example.com" }, email_data: {} };
  const { status, requests } = await call(await signedRequest(hookPayload));
  assertEquals(status, 400);
  assertEquals(requests.length, 0);
});

Deno.test("sends nothing for an unknown user", async () => {
  const { status, emails } = await call(await signedRequest(payload), {
    [USER_PATH]: () => Response.json({ message: "User not found" }, { status: 404 }),
  });
  assertEquals(status, 404);
  assertEquals(emails, []);
});

Deno.test("sends nothing when it was already sent or an admin turned it off", async () => {
  const silencing: FetchRoutes[] = [
    { "/rest/v1/rpc/has_welcome_email": () => Response.json(true) },
    { "/rest/v1/rpc/get_notification_flag": () => Response.json(false) },
  ];
  for (const routes of silencing) {
    const { status, body, emails } = await call(await signedRequest(payload), routes);
    assertEquals(status, 200);
    assertEquals(body, { data: { sent: false }, error: null });
    assertEquals(emails, []);
  }
});

Deno.test("reports a send that failed", async () => {
  const { status, body } = await call(await signedRequest(payload), {
    "/emails": () => Response.json({ message: "down" }, { status: 500 }),
  });
  assertEquals(status, 502);
  assertEquals(body.data, null);
});

Deno.test("two requests at once carry the same key, so Resend sends one email", async () => {
  const keys: (string | null)[] = [];
  for (let i = 0; i < 2; i++) {
    const { requests } = await call(await signedRequest(payload));
    const sends = requests.filter(({ path }) => path === "/emails");
    keys.push(...sends.map(({ headers }) => headers.get("idempotency-key")));
  }
  assertEquals(keys, [`welcome-email/${USER_ID}`, `welcome-email/${USER_ID}`]);
});

for (const name of ["concurrent_idempotent_requests", "invalid_idempotent_request"]) {
  Deno.test(`Resend answering ${name} means the email already went out`, async () => {
    const { status, body, requests } = await call(await signedRequest(payload), {
      "/emails": () => Response.json({ name, message: "key in use" }, { status: 409 }),
    });
    assertEquals(status, 200);
    assertEquals(body, { data: { sent: false }, error: null });
    assertEquals(requests.filter(({ path }) => path.endsWith("/log_email")).length, 0);
  });
}
