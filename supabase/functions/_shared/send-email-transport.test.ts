import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { buildFrom } from "./build-from.ts";
import { captureConsole } from "./tests/capture-console.ts";
import { type CapturedRequest, withStubbedFetch } from "./tests/stub-fetch.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");

const { sendViaTransport } = await import("./send-email-transport.ts");

const message = {
  to: "sarah@example.test",
  subject: "Reset your password",
  html: "<p>Hello</p>",
  template: "recovery",
};

const LOG_EMAIL_PATH = "/rest/v1/rpc/log_email";
const sent = () => Response.json({ id: "email_1" });
const recorded = () => new Response(null, { status: 204 });

function setEmailEnv(vars: Record<string, string>): void {
  for (const name of ["ENV", "RESEND_API_KEY", "LOCAL_EMAIL_CAPTURE", "EMAIL_REDIRECT_TO"]) {
    if (vars[name]) Deno.env.set(name, vars[name]);
    else Deno.env.delete(name);
  }
}

Deno.test("without a provider key or local capture, delivery fails and is logged", async () => {
  setEmailEnv({ ENV: "production" });

  const logged = await captureConsole(() =>
    withStubbedFetch({}, async (requests) => {
      const result = await sendViaTransport(message);
      assertEquals(result.data, null);
      assertEquals(result.error?.code, "EMAIL_004");
      assertEquals(requests.length, 0);
    }),
  );
  assertStringIncludes(logged, "RESEND_API_KEY");
});

Deno.test("a blank recipient never reaches the provider", async () => {
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
  await captureConsole(() =>
    withStubbedFetch({}, async (requests) => {
      const result = await sendViaTransport({ ...message, to: "  " });
      assertEquals(result.error?.code, "EMAIL_003");
      assertEquals(requests.length, 0);
    }),
  );
});

Deno.test("a send that the provider answers without an id is recorded without one", async () => {
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
  await captureConsole(() =>
    withStubbedFetch(
      { "/emails": () => Response.json({}), [LOG_EMAIL_PATH]: recorded },
      async (requests, backgroundWork) => {
        await sendViaTransport(message);
        await backgroundWork();
        const records = requests.filter(({ path }) => path === LOG_EMAIL_PATH);
        assertEquals(
          records.map(({ body }) => "p_provider_id" in JSON.parse(body)),
          [false],
        );
      },
    ),
  );
});

Deno.test("each send leaves one line in the log, which never shows who received it", async () => {
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
  const providerAnswers = [
    sent,
    () =>
      Response.json(
        { name: "validation_error", message: `Invalid to field: ${message.to}` },
        { status: 422 },
      ),
  ];

  for (const answer of providerAnswers) {
    const logged = await captureConsole(() =>
      withStubbedFetch({ "/emails": answer, [LOG_EMAIL_PATH]: recorded }, async (requests) => {
        await sendViaTransport(message);
        assertEquals(requests.filter(({ path }) => path === "/emails").length, 1);
      }),
    );
    assertEquals(logged.split("\n").length, 1);
    assertStringIncludes(logged, message.subject);
    assertEquals(logged.includes("sarah"), false);
    assertEquals(logged.includes("example.test"), false);
  }
});

async function recipientsReached(env: Record<string, string>) {
  setEmailEnv({ RESEND_API_KEY: "test-resend-key", ...env });
  let reached: unknown[] = [];
  let recordedFor: unknown[] = [];
  let errorCode: string | undefined;
  const logged = await captureConsole(() =>
    withStubbedFetch(
      { "/emails": sent, [LOG_EMAIL_PATH]: recorded },
      async (requests, backgroundWork) => {
        errorCode = (await sendViaTransport(message)).error?.code;
        await backgroundWork();
        recordedFor = requests
          .filter(({ path }) => path === LOG_EMAIL_PATH)
          .map(({ body }) => JSON.parse(body).p_to_email);
        reached = requests
          .filter(({ path }) => path === "/emails")
          .flatMap(({ body }) => JSON.parse(body).to);
      },
    ),
  );
  return { reached, recordedFor, errorCode, logged };
}

Deno.test("production writes to the real recipient, even with a leftover redirect", async () => {
  const env = { ENV: "production", EMAIL_REDIRECT_TO: "team@example.test" };
  const { reached, logged } = await recipientsReached(env);
  assertEquals(reached, [message.to]);
  assertEquals(logged.includes("redirected"), false);
});

for (const ENV of ["", "staging"]) {
  Deno.test(`ENV="${ENV}" writes only to the redirect address`, async () => {
    const { reached, recordedFor, logged } = await recipientsReached({
      ENV,
      EMAIL_REDIRECT_TO: "team@example.test",
    });
    assertEquals(reached, ["team@example.test"]);
    assertEquals(recordedFor, ["team@example.test"]);
    const warning = logged.split("\n").find((line) => line.includes("redirected"));
    assertEquals(JSON.parse(warning ?? "{}").level, "warn");
    assertEquals(/example|REDACTED/.test(warning ?? ""), false);
  });

  Deno.test(`ENV="${ENV}" without a redirect address sends nothing and says why`, async () => {
    const { reached, errorCode, logged } = await recipientsReached({ ENV });
    assertEquals(reached, []);
    assertEquals(errorCode, "EMAIL_005");
    assertStringIncludes(logged, "EMAIL_REDIRECT_TO");
  });
}

Deno.test("a sent email is recorded without its content", async () => {
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
  const link = "https://app.example.com/confirm?token_hash=secret-token";
  await captureConsole(() =>
    withStubbedFetch(
      { "/emails": sent, [LOG_EMAIL_PATH]: recorded },
      async (requests, backgroundWork) => {
        await sendViaTransport({ ...message, html: `<a href="${link}">Go</a>` });
        await backgroundWork();
        const records = requests.filter(({ path }) => path === LOG_EMAIL_PATH);
        assertEquals(
          records.map(({ body }) => JSON.parse(body)),
          [
            {
              p_to_email: message.to,
              p_subject: message.subject,
              p_template: "recovery",
              p_provider_id: "email_1",
            },
          ],
        );
      },
    ),
  );
});

Deno.test(
  "an email that was not sent is not recorded, so a retry is not taken for a repeat",
  async () => {
    setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
    const rejected = () => Response.json({ message: "down" }, { status: 500 });
    await captureConsole(() =>
      withStubbedFetch({ "/emails": rejected }, async (requests, backgroundWork) => {
        await sendViaTransport(message);
        await backgroundWork();
        assertEquals(requests.filter(({ path }) => path === LOG_EMAIL_PATH).length, 0);
      }),
    );
  },
);

Deno.test(
  "a record that fails is reported, and does not turn a sent email into a failure",
  async () => {
    setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
    const failures = [
      () => Response.json({ message: "database is down" }, { status: 500 }),
      () => {
        throw new TypeError("connection refused");
      },
    ];
    for (const fail of failures) {
      let reports: CapturedRequest[] = [];
      const routes = {
        "/emails": sent,
        [LOG_EMAIL_PATH]: fail,
        "/rest/v1/rpc/log_event": recorded,
      };
      await captureConsole(() =>
        withStubbedFetch(routes, async (requests, backgroundWork) => {
          assertEquals((await sendViaTransport(message)).data, { id: "email_1" });
          await backgroundWork();
          reports = requests.filter(({ path }) => path === "/rest/v1/rpc/log_event");
        }),
      );
      assertEquals(
        reports.map(({ body }) => JSON.parse(body).p_message),
        ["a sent email could not be recorded"],
      );
    }
  },
);

Deno.test(
  "Resend gets the sender of the project and the HTML, and writes the text part itself",
  async () => {
    setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
    await captureConsole(() =>
      withStubbedFetch({ "/emails": sent, [LOG_EMAIL_PATH]: recorded }, async (requests) => {
        await sendViaTransport(message);
        assertEquals(JSON.parse(requests[0]?.body ?? "{}"), {
          from: buildFrom(),
          to: [message.to],
          subject: message.subject,
          html: message.html,
        });
      }),
    );
  },
);
