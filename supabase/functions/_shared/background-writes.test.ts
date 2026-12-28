Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "./capture-console.ts";
import { withStubbedFetch } from "./stub-fetch.ts";
import type { UserCall } from "./user-endpoint.ts";

const { createServiceClient } = await import("./supabase-client.ts");
const { makeTrackError, trackUnverifiedWebhook } = await import("./track-error.ts");
const { logFileEvent } = await import("./log-file-event.ts");

const admin = createServiceClient();
const writes: Record<string, () => void> = {
  trackError: () => makeTrackError("test", admin)("it broke", {}),
  logFileEvent: () => logFileEvent({ admin, userId: "u" } as UserCall, "test", "file_deleted", {}),
};

for (const [name, write] of Object.entries(writes)) {
  Deno.test({
    name: `${name} keeps the function alive until the write ends`,
    sanitizeOps: false,
    sanitizeResources: false,
    async fn() {
      let isWritten = false;
      const slowLog = async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        isWritten = true;
        return Response.json(null);
      };
      await withStubbedFetch({ "/rest/v1/rpc/log_event": slowLog }, async (_, backgroundWork) => {
        write();
        assertEquals(isWritten, false);
        await backgroundWork();
        assertEquals(isWritten, true);
      });
    },
  });

  Deno.test({
    name: `${name} says so when the database refuses the write`,
    sanitizeOps: false,
    sanitizeResources: false,
    async fn() {
      const refuse = () => Response.json({ code: "42501", message: "refused" }, { status: 403 });
      const output = await captureConsole(() =>
        withStubbedFetch({ "/rest/v1/rpc/log_event": refuse }, async (_, backgroundWork) => {
          write();
          await backgroundWork();
        }),
      );
      assertStringIncludes(output, "refused");
    },
  });
}

Deno.test({
  name: "trackError stores no email address, at any depth",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      { "/rest/v1/rpc/log_event": () => Response.json(null) },
      async (requests, backgroundWork) => {
        makeTrackError("test", admin)("no mailbox for sarah@example.test", {
          code: "E1",
          detail: { to: ["sarah@example.test"] },
        });
        await backgroundWork();
        const { p_message, p_context } = JSON.parse(requests[0]?.body ?? "{}");
        assertEquals(p_message, "no mailbox for [REDACTED]");
        assertEquals(p_context, { code: "E1", detail: { to: ["[REDACTED]"] } });
      },
    );
  },
});

type TrackError = ReturnType<typeof makeTrackError>;

const alertsPerMinute = 10;

async function alertsSentBy(report: (trackError: TrackError) => void): Promise<string[]> {
  let alerts: string[] = [];
  const accept = () => Response.json({ status: 1 });
  await withStubbedFetch(
    { "/rest/v1/rpc/log_event": () => Response.json(null), "/batch": accept, "/i/": accept },
    async (requests, backgroundWork) => {
      report(makeTrackError("test", admin));
      await backgroundWork();
      alerts = requests.filter(({ path }) => !path.startsWith("/rest/")).map(({ body }) => body);
    },
  );
  return alerts;
}

function alertsSentFor(times: number, message: string): Promise<string[]> {
  return alertsSentBy((trackError) => {
    for (let i = 0; i < times; i++) trackError(message, { user_id: "u-1", detail: "private" });
  });
}

const fingerprintOf = (alert: string) =>
  JSON.parse(alert).batch[0].properties.$exception_fingerprint;

Deno.test({
  name: "trackError tells a person through PostHog, without the context",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    try {
      const [alert = "", ...more] = await alertsSentFor(1, "no mailbox for sarah@example.test");
      const { properties } = JSON.parse(alert).batch[0];
      assertEquals(more, []);
      assertEquals(properties.$exception_list[0].value, "no mailbox for [REDACTED]");
      assertEquals(properties.$exception_fingerprint, "test: no mailbox for [REDACTED]");
      assertEquals([properties.user_id, properties.detail], [undefined, undefined]);
      assertEquals(
        (await alertsSentFor(alertsPerMinute + 1, "it broke again")).length,
        alertsPerMinute,
      );
    } finally {
      Deno.env.delete("NEXT_PUBLIC_POSTHOG_KEY");
    }
  },
});

Deno.test({
  name: "a wrong webhook secret opens its own alert, apart from an unsigned request",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    try {
      const alerts = await alertsSentBy((trackError) => {
        trackUnverifiedWebhook("hook", trackError, "missing_headers");
        trackUnverifiedWebhook("hook", trackError, "signature_mismatch");
      });
      assertEquals(alerts.map(fingerprintOf).sort(), [
        "test: webhook not verified: missing_headers",
        "test: webhook not verified: signature_mismatch",
      ]);
    } finally {
      Deno.env.delete("NEXT_PUBLIC_POSTHOG_KEY");
    }
  },
});

Deno.test({
  name: "trackError says so when PostHog refuses the alert",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("NEXT_PUBLIC_POSTHOG_KEY", "phc_wrong");
    const refuse = () => Response.json({ type: "authentication_error" }, { status: 401 });
    try {
      const output = await captureConsole(() =>
        withStubbedFetch(
          { "/rest/v1/rpc/log_event": () => Response.json(null), "/batch": refuse, "/i/": refuse },
          async (_, backgroundWork) => {
            makeTrackError("test", admin)("it broke with a wrong key", {});
            await backgroundWork();
          },
        ),
      );
      assertStringIncludes(output, "PostHog alert failed");
    } finally {
      Deno.env.delete("NEXT_PUBLIC_POSTHOG_KEY");
    }
  },
});

Deno.test({
  name: "trackError sends no alert without a PostHog key",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    assertEquals(await alertsSentFor(1, "it broke"), []);
  },
});
