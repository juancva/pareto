import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "./capture-console.ts";
import { withStubbedFetch } from "./stub-fetch.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

const { sendViaTransport } = await import("./send-email-transport.ts");

const message = {
  to: "sarah@example.test",
  subject: "Reset your password",
  html: "<p>Hello</p>",
  text: "Hello",
  from: "App <noreply@example.test>",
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

Deno.test("the logs never show who received the email", async () => {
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
    assertStringIncludes(logged, message.subject);
    assertEquals(logged.includes("sarah"), false);
    assertEquals(logged.includes("example.test"), false);
  }
});

async function recipientsReached(env: Record<string, string>) {
  setEmailEnv({ RESEND_API_KEY: "test-resend-key", ...env });
  let reached: unknown[] = [];
  let errorCode: string | undefined;
  const logged = await captureConsole(() =>
    withStubbedFetch({ "/emails": sent, [LOG_EMAIL_PATH]: recorded }, async (requests) => {
      errorCode = (await sendViaTransport(message)).error?.code;
      reached = requests
        .filter(({ path }) => path === "/emails")
        .flatMap(({ body }) => JSON.parse(body).to);
    }),
  );
  return { reached, errorCode, logged };
}

Deno.test("production writes to the real recipient, even with a leftover redirect", async () => {
  const env = { ENV: "production", EMAIL_REDIRECT_TO: "team@example.test" };
  const { reached, logged } = await recipientsReached(env);
  assertEquals(reached, [message.to]);
  assertEquals(logged.includes("redirected"), false);
});

for (const ENV of ["", "development", "staging"]) {
  Deno.test(`ENV="${ENV}" writes only to the redirect address`, async () => {
    const { reached, logged } = await recipientsReached({
      ENV,
      EMAIL_REDIRECT_TO: "team@example.test",
    });
    assertEquals(reached, ["team@example.test"]);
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
        await sendViaTransport({ ...message, html: `<a href="${link}">Go</a>`, text: link });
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
      withStubbedFetch({ "/emails": rejected }, async (requests) => {
        await sendViaTransport(message);
        assertEquals(requests.filter(({ path }) => path === LOG_EMAIL_PATH).length, 0);
      }),
    );
  },
);

Deno.test("the caller has its answer before a slow record is written", async () => {
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
  const slowRecord = Promise.withResolvers<Response>();
  const routes = { "/emails": sent, [LOG_EMAIL_PATH]: () => slowRecord.promise };
  await captureConsole(() =>
    withStubbedFetch(routes, async () => {
      assertEquals((await sendViaTransport(message)).data, { id: "email_1" });
      slowRecord.resolve(recorded());
    }),
  );
});

Deno.test("a record that fails does not turn a sent email into a failure", async () => {
  setEmailEnv({ ENV: "production", RESEND_API_KEY: "test-resend-key" });
  const failures = [
    () => Response.json({ message: "database is down" }, { status: 500 }),
    () => {
      throw new TypeError("connection refused");
    },
  ];
  for (const fail of failures) {
    const logged = await captureConsole(() =>
      withStubbedFetch({ "/emails": sent, [LOG_EMAIL_PATH]: fail }, async () => {
        assertEquals((await sendViaTransport(message)).data, { id: "email_1" });
      }),
    );
    assertStringIncludes(logged, "could not be recorded");
  }
});

async function captureOneEmail(listener: Deno.TcpListener): Promise<string> {
  using connection = await listener.accept();
  const say = (line: string) => connection.write(new TextEncoder().encode(`${line}\r\n`));
  await say("220 ready");
  const buffer = new Uint8Array(4096);
  let heard = "";
  while (!heard.endsWith("\r\n.\r\n")) {
    if (heard) await say(heard.endsWith("DATA\r\n") ? "354 go on" : "250 ok");
    heard += new TextDecoder().decode(buffer.subarray(0, (await connection.read(buffer)) ?? 0));
  }
  await say("250 captured");
  return heard;
}

Deno.test("local capture keeps both parts of an email, the text and the HTML", async () => {
  using listener = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  setEmailEnv({ LOCAL_EMAIL_CAPTURE: "true" });
  Deno.env.set("MAILPIT_HOST", "127.0.0.1");
  Deno.env.set("MAILPIT_PORT", String(listener.addr.port));
  const captured = captureOneEmail(listener);
  await captureConsole(() =>
    withStubbedFetch({ [LOG_EMAIL_PATH]: recorded }, async () => {
      const text = "First line\n.second line";
      assertEquals((await sendViaTransport({ ...message, text })).error, null);
    }),
  );
  const email = await captured;
  const boundary = email.match(/multipart\/alternative; boundary="(.+)"/)?.[1] ?? "";
  const parts = email.split(`--${boundary}`).slice(1);
  assertEquals(parts.length, 3);
  assertStringIncludes(parts[0] ?? "", "text/plain; charset=utf-8");
  assertStringIncludes(parts[0] ?? "", "First line\r\n..second line");
  assertStringIncludes(parts[1] ?? "", "text/html; charset=utf-8");
  assertStringIncludes(parts[1] ?? "", message.html);
});

Deno.test("local capture without MAILPIT_PORT fails and says how to set it", async () => {
  setEmailEnv({ LOCAL_EMAIL_CAPTURE: "true" });
  Deno.env.delete("MAILPIT_PORT");

  let result: Awaited<ReturnType<typeof sendViaTransport>> | undefined;
  const logged = await captureConsole(async () => {
    result = await sendViaTransport(message);
  });

  assertEquals(result?.data, null);
  assertEquals(result?.error?.code, "EMAIL_TRANSPORT_LOCAL");
  for (const text of [result?.error?.message ?? "", logged]) {
    assertStringIncludes(text, "MAILPIT_PORT");
    assertStringIncludes(text, "`smtp_port` under `[local_smtp]`");
    assertStringIncludes(text, "pnpm dev:start");
  }
});
