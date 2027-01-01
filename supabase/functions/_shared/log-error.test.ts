import { assertEquals, assertRejects, assertStringIncludes } from "jsr:@std/assert@1";

import { type LogError, logUnverifiedWebhook, makeLogError, requireAlert } from "./log-error.ts";
import { captureConsole, errorsIn } from "./tests/capture-console.ts";
import { withStubbedFetch } from "./tests/stub-fetch.ts";

const PRIVATE_MESSAGE = "no mailbox for sarah@example.test at https://app.test/a?signature=abc123";
const CLEAN_MESSAGE = "no mailbox for [REDACTED] at https://app.test/a?[REDACTED]";
const USER_ID = "00000000-0000-4000-8000-000000000001";
const ALERTS_PER_MINUTE = 10;

const accept = () => Response.json({ status: 1 });
const refuse = () => Response.json({ type: "authentication_error" }, { status: 401 });

async function withPostHog(answer: () => Response | Promise<Response>, run: () => Promise<void>) {
  Deno.env.set("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  let alerts: string[] = [];
  try {
    const logged = await captureConsole(() =>
      withStubbedFetch({ "/batch": answer, "/i/": answer }, async (requests, backgroundWork) => {
        await run();
        await backgroundWork();
        alerts = requests.map(({ body }) => body);
      }),
    );
    const properties = alerts.map((alert) => JSON.parse(alert).batch[0].properties);
    return { logged, properties };
  } finally {
    Deno.env.delete("NEXT_PUBLIC_POSTHOG_KEY");
  }
}

const alertsOf = (report: (logError: LogError) => void) =>
  withPostHog(accept, async () => report(makeLogError("test")));

Deno.test("an error is one clean line in the log and one clean alert", async () => {
  const { logged, properties } = await alertsOf((logError) =>
    logError(PRIVATE_MESSAGE, {
      code: "E1",
      user_id: USER_ID,
      detail: { to: ["sarah@example.test"], token: "abc123" },
    }),
  );
  const detail = { to: ["[REDACTED]"], token: "[REDACTED]" };
  assertEquals(errorsIn(logged), [
    { source: "test", message: CLEAN_MESSAGE, context: { code: "E1", user_id: USER_ID, detail } },
  ]);
  const [alert, ...more] = properties;
  assertEquals(more, []);
  assertEquals(alert.$exception_list[0].value, CLEAN_MESSAGE);
  assertEquals(alert.$exception_fingerprint, `test: ${CLEAN_MESSAGE}`);
  assertEquals(
    [alert.source, alert.code, alert.user_id, alert.detail],
    ["test", "E1", "[REDACTED]", detail],
  );
});

Deno.test("an error that repeats is always in the log, and its alerts have a limit", async () => {
  const times = ALERTS_PER_MINUTE + 1;
  const { logged, properties } = await alertsOf((logError) => {
    for (let sent = 0; sent < times; sent++) logError("it broke again", {});
  });
  assertEquals([errorsIn(logged).length, properties.length], [times, ALERTS_PER_MINUTE]);
});

Deno.test("the function stays alive until PostHog takes the alert", async () => {
  const postHog = Promise.withResolvers<void>();
  let isTaken = false;
  await withPostHog(
    async () => {
      await postHog.promise;
      isTaken = true;
      return accept();
    },
    async () => {
      makeLogError("test")("it broke slowly", {});
      assertEquals(isTaken, false);
      postHog.resolve();
    },
  );
  assertEquals(isTaken, true);
});

Deno.test(
  "a wrong webhook secret opens its own alert, apart from an unsigned request",
  async () => {
    const { properties } = await alertsOf((logError) => {
      logUnverifiedWebhook("hook", logError, "missing_headers");
      logUnverifiedWebhook("hook", logError, "signature_mismatch");
    });
    assertEquals(properties.map(({ $exception_fingerprint }) => $exception_fingerprint).sort(), [
      "test: webhook not verified: missing_headers",
      "test: webhook not verified: signature_mismatch",
    ]);
  },
);

Deno.test(
  "an alert that PostHog refuses is in the log, and fails the work that needs it",
  async () => {
    const { logged } = await withPostHog(refuse, async () => {
      makeLogError("test")("it broke with a wrong key", {});
      await assertRejects(() => requireAlert("test", "a person must know", {}));
    });
    assertEquals(
      errorsIn(logged).filter(({ message }) => message === "PostHog alert failed").length,
      2,
    );
    assertStringIncludes(logged, "a person must know");
  },
);
