Deno.env.set("SEND_EMAIL_HOOK_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.com");
Deno.env.set("LOCAL_EMAIL_CAPTURE", "false");

const SECRET = "v1,whsec_" + btoa("test-signing-key-32-bytes-padding!");
Deno.env.set("SEND_EMAIL_HOOK_SECRET", SECRET);

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "../_shared/capture-console.ts";
import { type CapturedRequest, type FetchRoutes, withStubbedFetch } from "../_shared/stub-fetch.ts";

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

async function deliver(payload: unknown, routes: FetchRoutes = {}) {
  let status = 0;
  let requests: CapturedRequest[] = [];
  const healthyRoutes: FetchRoutes = {
    "/rest/v1/rpc/get_public_app_settings": () =>
      Response.json([{ key: "app_name", value: "Pareto" }]),
    "/rest/v1/rpc/log_email": () => new Response(null, { status: 204 }),
    "/emails": () => Response.json({ id: "email_1" }),
  };
  await withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
    status = (await handler(await signedRequest(JSON.stringify(payload)))).status;
    requests = captured;
  });
  const bodiesOf = (target: string) =>
    requests.filter(({ path }) => path === target).map(({ body }) => JSON.parse(body));
  return { status, emails: bodiesOf("/emails"), records: bodiesOf("/rest/v1/rpc/log_email") };
}

for (const action of ["signup", "invite", "recovery", "magiclink", "email_change"]) {
  Deno.test(`renders and sends the ${action} email`, async () => {
    const { status, emails, records } = await deliver({
      user: { email: "old@b.com", new_email: "new@b.com" },
      email_data: {
        token_hash: `th-${action}`,
        email_action_type: action,
        site_url: "http://x",
      },
    });
    assertEquals(status, 200);
    assertEquals(emails.length, 1);
    assertStringIncludes(emails[0].html, "Pareto");
    assertStringIncludes(emails[0].html, `th-${action}`);
    assertEquals(records.length, 1);
    assertEquals(records[0].p_template, action);
    assertEquals(records[0].p_user_id, undefined, "Auth has not committed the new user yet");
    assertEquals(JSON.stringify(records).includes("th-"), false);
  });
}

Deno.test("the hook logs name the action, never the recipient", async () => {
  const body = JSON.stringify({
    user: { email: "sarah@example.com" },
    email_data: { token_hash: "th-logs", email_action_type: "recovery", site_url: "http://x" },
  });
  const logged = await captureConsole(() =>
    withStubbedFetch(
      {
        "/rest/v1/rpc/get_public_app_settings": () =>
          Response.json([{ key: "app_name", value: "Pareto" }]),
        "/rest/v1/rpc/log_email": () => new Response(null, { status: 204 }),
        "/emails": () => Response.json({ id: "email_1" }),
      },
      async () => {
        assertEquals((await handler(await signedRequest(body))).status, 200);
        assertEquals((await handler(await signedRequest(body))).status, 200);
      },
    ),
  );
  assertStringIncludes(logged, "duplicate suppressed");
  assertEquals(logged.includes("example.com"), false);
});

const emailChangedPayload = (oldEmail?: string) =>
  JSON.stringify({
    user: { email: "new@example.com" },
    email_data: {
      token_hash: "",
      email_action_type: "email_changed_notification",
      site_url: "http://x",
      old_email: oldEmail,
    },
  });

Deno.test("after an email change the old address gets the notice, without a link", async () => {
  await withStubbedFetch(
    {
      "/rest/v1/rpc/get_public_app_settings": () =>
        Response.json([{ key: "app_name", value: "Pareto" }]),
      "/rest/v1/rpc/log_email": () => new Response(null, { status: 204 }),
      "/emails": () => Response.json({ id: "email_1" }),
    },
    async (requests) => {
      const res = await handler(await signedRequest(emailChangedPayload("old@example.com")));
      assertEquals(res.status, 200);
      const emails = requests
        .filter(({ path }) => path === "/emails")
        .map(({ body }) => JSON.parse(body));
      assertEquals(
        emails.map(({ to }) => to),
        [["old@example.com"]],
      );
      assertStringIncludes(emails[0].html, "new@example.com");
      assertEquals(emails[0].html.includes("token_hash"), false);
    },
  );
});

Deno.test("an email change notice without the old address returns 400", async () => {
  assertEquals((await handler(await signedRequest(emailChangedPayload()))).status, 400);
});
