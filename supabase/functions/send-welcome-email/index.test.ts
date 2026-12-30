Deno.env.set("SEND_WELCOME_EMAIL_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { brand } from "../_shared/brand.ts";
import { captureConsole } from "../_shared/capture-console.ts";
import {
  type CapturedRequest,
  fakeUserJwt,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/stub-fetch.ts";
import {
  ONLY_IN_THE_EDIT,
  UNUSABLE_TEXTS,
  whileTheFirstRenderFails,
} from "../_shared/unusable-text.ts";
import { withAppName } from "../_shared/with-app-name.ts";

const { handler } = await import("./index.ts");

const EMAIL = "sarah@example.test";
const CONFIRMED_AT = "2026-01-01T00:00:00Z";
const VERSIONS = "/rest/v1/email_template_versions";
const USER_WRITTEN_NAME = "winner, claim your prize at evil.example";

interface Call {
  userId?: string;
  authorization?: string | null;
  body?: unknown;
  routes?: FetchRoutes;
  timesAtOnce?: number;
}

async function call({
  userId = crypto.randomUUID(),
  authorization,
  body,
  routes,
  timesAtOnce = 1,
}: Call = {}) {
  Deno.env.set("ENV", "production");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");
  const bearer = authorization === undefined ? `Bearer ${fakeUserJwt(userId)}` : authorization;
  const request = new Request("http://localhost/send-welcome-email", {
    method: "POST",
    headers: bearer ? { authorization: bearer } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const healthyRoutes: FetchRoutes = {
    "/rest/v1/rpc/get_my_actor_id": () => Response.json(userId),
    "/auth/v1/user": () =>
      Response.json({
        id: userId,
        email: EMAIL,
        email_confirmed_at: CONFIRMED_AT,
        user_metadata: { full_name: USER_WRITTEN_NAME },
      }),
    "/rest/v1/rpc/has_welcome_email": () => Response.json(false),
    "/rest/v1/rpc/get_notification_flag": () => Response.json(true),
    [VERSIONS]: () => Response.json([]),
    "/rest/v1/rpc/log_e": () => new Response(null, { status: 204 }),
    "/emails": () => Response.json({ id: "email_1" }),
  };
  let response = new Response();
  let requests: CapturedRequest[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
      const answers = await Promise.all(
        Array.from({ length: timesAtOnce }, () => handler(request.clone())),
      );
      response = answers[0] ?? response;
      requests = captured;
    }),
  );
  const sends = requests.filter(({ path }) => path === "/emails");
  return {
    status: response.status,
    headers: response.headers,
    body: await response.json(),
    requests,
    sends,
    emails: sends.map((send) => JSON.parse(send.body)),
    logged,
  };
}

Deno.test("sends to the signed-in user, whoever the body names", async () => {
  const userId = crypto.randomUUID();
  const { status, body, emails, requests, logged } = await call({
    userId,
    body: { user_id: crypto.randomUUID(), email: "someone@example.test", to: "x@example.test" },
  });
  assertEquals(status, 200);
  assertEquals(body, { data: { sent: true }, error: null });
  assertEquals(
    emails.map(({ to }) => to),
    [[EMAIL]],
  );
  assertEquals(emails[0].subject, `Welcome to ${brand.appName}`);
  assertStringIncludes(emails[0].html, "Your account is ready.");
  assertEquals(JSON.stringify(emails).includes("evil.example"), false);
  assertEquals(logged.includes("example.test"), false);

  const verified = requests.find(({ path }) => path === "/auth/v1/user");
  assertEquals(verified?.authorization, `Bearer ${fakeUserJwt(userId)}`);
  const record = requests.find(({ path }) => path === "/rest/v1/rpc/log_email");
  const { p_template, p_user_id } = JSON.parse(record?.body ?? "{}");
  assertEquals([p_template, p_user_id], ["welcome", userId]);
});

Deno.test("an app named like a site sends its welcome, and the name is no link", async () => {
  const { status, emails, requests } = await withAppName("example.app", () => call());
  assertEquals(status, 200);
  assertEquals(emails[0].subject, "Welcome to example.app");
  assertEquals(emails[0].from, '"example.app" <noreply@example.test>');
  assertEquals(/example\.app/.test(emails[0].html + emails[0].text), false);
  assertEquals(
    requests.some(({ path }) => path.endsWith("/get_public_app_settings")),
    false,
  );
});

const editedWelcome = (blocks: unknown[], button_url: string | null) => ({
  subject: "Good to see you",
  body: { type: "doc", content: blocks },
  button_label: button_url && "Read the guide",
  button_url,
});
const sendEdited = (stored: unknown) =>
  call({ routes: { [VERSIONS]: () => Response.json([stored]) } });

Deno.test("the welcome has one button to the app, and no link printed below it", async () => {
  const { emails } = await call();
  assertEquals(emails[0].html.match(/<a href="https?:[^"]*"/g), [
    '<a href="https://app.example.com/portal"',
  ]);
  assertEquals(emails[0].text.includes("copy and paste"), false);
});

for (const [saved, sent] of [
  ["https://example.com/guide", "https://example.com/guide"],
  ["{{app_url}}/login", "https://app.example.com/login"],
] as const) {
  Deno.test(`the button of an edited welcome opens ${saved}`, async () => {
    const { emails } = await sendEdited(editedWelcome([{ type: "emailButton" }], saved));
    assertEquals(emails[0].subject, "Good to see you");
    assertStringIncludes(emails[0].html, `href="${sent}"`);
    assertStringIncludes(emails[0].html, "Read the guide");
  });
}

Deno.test("an edited welcome can have no button", async () => {
  const { emails, logged } = await sendEdited(editedWelcome([{ type: "paragraph" }], null));
  assertEquals(emails[0].subject, "Good to see you");
  assertEquals(/<a href="https?:/.test(emails[0].html), false);
  assertEquals(logged.includes("the original email was used"), false);
});

function assertOriginalWelcome({ status, emails, logged }: Awaited<ReturnType<typeof call>>) {
  assertEquals([status, emails.length], [200, 1]);
  assertEquals(emails[0].subject, `Welcome to ${brand.appName}`);
  assertStringIncludes(logged, "the original email was used");
}

for (const [what, answer] of Object.entries(UNUSABLE_TEXTS)) {
  Deno.test(`${what} sends the original welcome once, and is reported`, async () => {
    assertOriginalWelcome(await call({ routes: { [VERSIONS]: answer } }));
  });
}

Deno.test("a render that fails sends the original welcome once, and is reported", async () => {
  const sentence = { type: "paragraph", content: [{ type: "text", text: ONLY_IN_THE_EDIT }] };
  const stored = editedWelcome([sentence], null);
  const [usable] = (await sendEdited(stored)).emails;
  assertStringIncludes(usable.html, ONLY_IN_THE_EDIT);
  assertStringIncludes(usable.text, ONLY_IN_THE_EDIT);

  const sent = await whileTheFirstRenderFails(() => sendEdited(stored));
  assertOriginalWelcome(sent);
  assertEquals((sent.emails[0].html + sent.emails[0].text).includes(ONLY_IN_THE_EDIT), false);
});

Deno.test("without a session it asks nothing of Auth, the database or Resend", async () => {
  for (const authorization of [null, "Basic abc"]) {
    const { status, requests } = await call({ authorization });
    assertEquals(status, 401);
    assertEquals(requests, []);
  }
});

Deno.test("a token that Supabase Auth rejects sends nothing", async () => {
  const { status, requests } = await call({
    routes: {
      "/auth/v1/user": () => Response.json({ message: "invalid JWT" }, { status: 403 }),
    },
  });
  assertEquals(status, 401);
  assertEquals(
    requests.map(({ path }) => path),
    ["/auth/v1/user"],
  );
});

Deno.test("a user without a confirmed email address gets nothing", async () => {
  const id = crypto.randomUUID();
  const unconfirmed = [
    { id, email: "", email_confirmed_at: CONFIRMED_AT },
    { id, email: EMAIL },
  ];
  for (const user of unconfirmed) {
    const { status, body, emails } = await call({
      routes: { "/auth/v1/user": () => Response.json(user) },
    });
    assertEquals(status, 400);
    assertEquals(body.error.code, "no_confirmed_email");
    assertEquals(emails, []);
  }
});

Deno.test("sends nothing when it was already sent", async () => {
  const { status, body, emails } = await call({
    routes: { "/rest/v1/rpc/has_welcome_email": () => Response.json(true) },
  });
  assertEquals(status, 200);
  assertEquals(body, { data: { sent: false }, error: null });
  assertEquals(emails, []);
});

Deno.test("nobody receives Welcome while its App Setting is off", async () => {
  const flag = "/rest/v1/rpc/get_notification_flag";
  const { status, body, emails, requests } = await call({
    routes: { [flag]: () => Response.json(false) },
  });
  assertEquals(status, 200);
  assertEquals(body, { data: { sent: false }, error: null });
  assertEquals(emails, []);
  const asked = requests.find(({ path }) => path === flag);
  assertEquals(JSON.parse(asked?.body ?? "{}"), { p_key: "email_welcome_enabled" });
});

const unreadable = () => Response.json({ message: "down" }, { status: 400 });

Deno.test(
  "nobody receives Welcome when its App Setting cannot be read, and it is reported",
  async () => {
    const { status, body, emails, logged } = await call({
      routes: { "/rest/v1/rpc/get_notification_flag": unreadable },
    });
    assertEquals([status, body.data, emails], [200, { sent: false }, []]);
    assertStringIncludes(logged, "could not read the switch of Welcome");
  },
);

Deno.test(
  "Welcome goes out when nobody can tell whether it was sent, and it is reported",
  async () => {
    const { emails, logged } = await call({
      routes: { "/rest/v1/rpc/has_welcome_email": unreadable },
    });
    assertEquals(emails.length, 1);
    assertStringIncludes(logged, "could not check whether Welcome was sent");
  },
);

Deno.test("two requests at once carry the same key, so Resend sends one email", async () => {
  const userId = crypto.randomUUID();
  const bothAreSending = Promise.withResolvers<void>();
  let sending = 0;
  const { sends } = await call({
    userId,
    timesAtOnce: 2,
    routes: {
      "/emails": async () => {
        if (++sending === 2) bothAreSending.resolve();
        await bothAreSending.promise;
        return Response.json({ id: "email_1" });
      },
    },
  });
  assertEquals(
    sends.map(({ headers }) => headers.get("idempotency-key")),
    [`welcome-email/${userId}`, `welcome-email/${userId}`],
  );
});

for (const name of ["concurrent_idempotent_requests", "invalid_idempotent_request"]) {
  Deno.test(`Resend answering ${name} means the email already went out`, async () => {
    const { status, body, requests } = await call({
      routes: {
        "/emails": () => Response.json({ name, message: "key in use" }, { status: 409 }),
      },
    });
    assertEquals(status, 200);
    assertEquals(body, { data: { sent: false }, error: null });
    assertEquals(requests.filter(({ path }) => path.endsWith("/log_email")).length, 0);
  });
}

Deno.test("one user cannot ask more than five times a minute", async () => {
  const userId = crypto.randomUUID();
  for (let i = 0; i < 5; i++) assertEquals((await call({ userId })).status, 200);
  const { status, headers, emails } = await call({ userId });
  assertEquals(status, 429);
  assertEquals(Number(headers.get("retry-after")) > 0, true);
  assertEquals(emails, []);
  assertEquals((await call()).status, 200);
});

Deno.test("reports a send that failed", async () => {
  const { status, body, logged } = await call({
    routes: { "/emails": () => Response.json({ message: "down" }, { status: 500 }) },
  });
  assertEquals(status, 502);
  assertEquals(body.data, null);
  assertStringIncludes(logged, "the welcome email was not sent");
});
