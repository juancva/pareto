Deno.env.set("ENV", "production");
Deno.env.delete("ALLOWED_ORIGINS");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { FakeTime } from "jsr:@std/testing@1/time";

import { EMAIL_CATALOG } from "../_shared/emails/catalog.ts";
import { captureConsole, errorsIn } from "../_shared/tests/capture-console.ts";
import {
  type CapturedRequest,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/tests/stub-fetch.ts";

const { handler } = await import("./index.ts");

const EMAIL = "sarah@example.test";
const AUTH_USER_ID = "00000000-0000-4000-8000-000000000001";
const USER_ID = "00000000-0000-4000-8000-000000000002";
const RECIPIENT = "/rest/v1/rpc/get_security_notice_recipient";
const PAUSED = { notice: "password_paused", auth_user_id: AUTH_USER_ID };

interface Call {
  body?: unknown;
  headers?: Record<string, string>;
  method?: string;
  routes?: FetchRoutes;
}

function bodyToSend(method: string, body: unknown): BodyInit | undefined {
  if (method !== "POST") return undefined;
  return body instanceof ReadableStream ? body : JSON.stringify(body);
}

async function call({
  body = PAUSED,
  headers = { apikey: "test-secret-key" },
  method = "POST",
  routes,
}: Call = {}) {
  Deno.env.set("ENV", "production");
  Deno.env.delete("LOCAL_EMAIL_CAPTURE");
  Deno.env.set("NEXT_PUBLIC_POSTHOG_KEY", "test-posthog-key");
  const healthyRoutes: FetchRoutes = {
    [RECIPIENT]: () => Response.json([{ user_id: USER_ID, email: EMAIL }]),
    "/rest/v1/email_template_versions": () => Response.json([]),
    "/emails": () => Response.json({ id: "email_1" }),
    "/batch/": () => Response.json({ status: 1 }),
  };
  let response = new Response();
  let requests: CapturedRequest[] = [];
  const logged = await captureConsole(() =>
    withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured, backgroundWork) => {
      response = await handler(
        new Request("http://localhost/send-security-notice", {
          method,
          headers,
          body: bodyToSend(method, body),
        }),
      );
      await backgroundWork();
      requests = captured;
    }),
  );
  Deno.env.delete("NEXT_PUBLIC_POSTHOG_KEY");
  const to = (path: string) => requests.filter((request) => request.path.startsWith(path));
  return {
    status: response.status,
    answer: await response.text(),
    requests,
    asked: to(RECIPIENT).map((request) => JSON.parse(request.body)),
    emails: to("/emails").map((request) => JSON.parse(request.body)),
    errors: errorsIn(logged),
    alerts: to("/batch/").map((request) => request.body),
    logged,
  };
}

const SENT = JSON.stringify({ data: { sent: true }, error: null });
const NOT_SENT = JSON.stringify({ data: { sent: false }, error: null });

const refused = {
  "the publishable key": { apikey: "test-publishable-key" },
  "the secret key as a session": { authorization: "Bearer test-secret-key" },
};
for (const [what, headers] of Object.entries(refused)) {
  Deno.test(`reads and sends nothing for ${what}`, async () => {
    const { status, asked, emails } = await call({ headers });
    assertEquals([status, asked, emails], [401, [], []]);
  });
}

Deno.test(
  "refuses in silence a call without a key, which cannot come from the database",
  async () => {
    using _aMinuteLater = new FakeTime(Date.now() + 61_000);
    const { status, requests, logged } = await call({ headers: {} });
    assertEquals([status, requests, logged], [401, [], ""]);
  },
);

Deno.test("alerts once a minute, without the key, when it refuses a secret key", async () => {
  using _aMinuteLater = new FakeTime(Date.now() + 61_000);
  const oldKey = { headers: { apikey: "sb_secret_revoked" } };
  const [first, second] = [await call(oldKey), await call(oldKey)];
  assertEquals([first.alerts.length, second.alerts.length], [1, 0]);
  assertStringIncludes(first.alerts[0]!, "if the database sent it, check secret_key in the Vault");
  assertEquals(JSON.stringify([first.errors, first.alerts]).includes("revoked"), false);
});

Deno.test("refuses other methods", async () => {
  const { status, answer } = await call({ method: "GET" });
  assertEquals([status, JSON.parse(answer).error.code], [405, "method_not_allowed"]);
});

Deno.test("writes to the address of the Login, whatever address the request names", async () => {
  const stranger = { email: "x@example.test", to: "x@example.test", user_id: "x" };
  const { status, answer, asked, emails, logged, alerts } = await call({
    body: { ...PAUSED, ...stranger },
  });
  assertEquals([status, answer], [200, SENT]);
  assertEquals(asked, [{ p_auth_user_id: AUTH_USER_ID }]);
  assertEquals(
    emails.map(({ to }) => to),
    [[EMAIL]],
  );
  assertEquals([logged.includes("example.test"), alerts], [false, []]);
});

Deno.test(
  "says what happened, that nobody got in, and how to get in, with one button",
  async () => {
    const { emails } = await call();
    const text = emails[0].text.replace(/\s+/g, " ");
    assertEquals(emails[0].subject, EMAIL_CATALOG.password_paused.original.subject);
    assertStringIncludes(text, "Nobody got in with those attempts");
    assertStringIncludes(text, "already logged in");
    assertEquals(emails[0].html.match(/<a href="https?:[^"]*"/g), [
      '<a href="https://app.example.com/forgot-password"',
    ]);
  },
);

Deno.test("sends nothing when the Login has nobody to tell", async () => {
  const { status, answer, emails, alerts } = await call({
    routes: { [RECIPIENT]: () => Response.json([]) },
  });
  assertEquals([status, answer, emails, alerts], [200, NOT_SENT, [], []]);
});

Deno.test("a failed send alerts, without the address", async () => {
  const { status, errors, alerts } = await call({
    routes: { "/emails": () => Response.json({ message: `${EMAIL} is down` }, { status: 500 }) },
  });
  assertEquals(status, 502);
  assertEquals(
    errors.map(({ source, message }) => [source, message]),
    [
      ["integration:resend", "outbound email failed"],
      ["send-security-notice", "a security notice was not sent"],
    ],
  );
  assertEquals(alerts.length, 1);
  assertStringIncludes(alerts[0]!, "a security notice was not sent");
  assertEquals(JSON.stringify([errors, alerts]).includes(EMAIL), false);
});

Deno.test("alerts when an error leaves the notice without an email", async () => {
  Deno.env.set("RESEND_FROM_EMAIL", "nobody");
  try {
    const { status, alerts } = await call();
    assertEquals([status, alerts.length], [500, 1]);
  } finally {
    Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
  }
});

Deno.test("answers and alerts when the body of a request cannot be read", async () => {
  const body = new ReadableStream({ pull: (stream) => stream.error(new Error("cut off")) });
  const { status, answer, alerts } = await call({ body });
  assertEquals([status, JSON.parse(answer).error.code], [500, "unexpected"]);
  assertEquals(alerts.length, 1);
});

Deno.test("alerts when it cannot read who to tell", async () => {
  const { status, emails, alerts } = await call({
    routes: { [RECIPIENT]: () => Response.json({ message: "down" }, { status: 400 }) },
  });
  assertEquals([status, emails, alerts.length], [500, [], 1]);
});

const FAILURE = {
  source: "background.cron",
  message: "The scheduled job purge-expired-rows failed",
  cause: "P0001",
};

Deno.test(
  "alerts of a failure in the database under its own name, and writes to nobody",
  async () => {
    const { status, asked, emails, alerts, errors } = await call({ body: { failure: FAILURE } });
    assertEquals([status, asked, emails, alerts.length], [200, [], [], 1]);
    const { properties } = JSON.parse(alerts[0]!).batch[0];
    assertEquals(
      [properties.$exception_fingerprint, properties.cause],
      [`${FAILURE.source}: ${FAILURE.message}`, FAILURE.cause],
    );
    assertEquals(errors, [
      { source: FAILURE.source, message: FAILURE.message, context: { cause: FAILURE.cause } },
    ]);
  },
);

Deno.test("answers an error when PostHog does not take the alert of the database", async () => {
  const refuse = () => Response.json({ type: "authentication_error" }, { status: 401 });
  const { status } = await call({ body: { failure: FAILURE }, routes: { "/batch/": refuse } });
  assertEquals(status, 500);
});

Deno.test("alerts for a notice that it does not know, or without a Login", async () => {
  const bodies = [
    { ...PAUSED, notice: "welcome" },
    { ...PAUSED, notice: "password_pause_failed" },
    { notice: "password_paused" },
    { failure: { ...FAILURE, message: 1 } },
    "text",
    null,
  ];
  for (const body of bodies) {
    const { status, asked, emails, errors } = await call({ body });
    assertEquals([status, asked, emails, errors.length], [400, [], [], 1]);
  }
});
