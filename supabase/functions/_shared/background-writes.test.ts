Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { captureConsole } from "./capture-console.ts";
import { withStubbedFetch } from "./stub-fetch.ts";
import type { UserCall } from "./user-endpoint.ts";

const { createServiceClient } = await import("./supabase-client.ts");
const { makeTrackError } = await import("./track-error.ts");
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
