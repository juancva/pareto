Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

import { type FetchRoutes, fakeUserJwt, withStubbedFetch } from "./stub-fetch.ts";

const { userEndpoint } = await import("./user-endpoint.ts");

const endpoint = userEndpoint("test-endpoint", (call) => Promise.resolve(call.ok("reached")));
const LOG_PATH = "/rest/v1/rpc/log_event";

async function answerWhenAuth(user: FetchRoutes[string]) {
  let response = new Response();
  let recorded: unknown[] = [];
  const routes = { "/auth/v1/user": user, [LOG_PATH]: () => Response.json(null) };
  await withStubbedFetch(routes, async (requests, backgroundWork) => {
    const authorization = `Bearer ${fakeUserJwt("11111111-1111-4111-8111-111111111111")}`;
    response = await endpoint(
      new Request("http://localhost/test", { method: "POST", headers: { authorization } }),
    );
    await backgroundWork();
    recorded = requests.filter(({ path }) => path === LOG_PATH);
  });
  const { error } = await response.json();
  return { status: response.status, code: error?.code, records: recorded.length };
}

const outages: Record<string, FetchRoutes[string]> = {
  "answers 503": () => new Response("down", { status: 503 }),
  "answers 500": () => Response.json({ message: "database is down" }, { status: 500 }),
  "cannot be reached": () => {
    throw new TypeError("connection refused");
  },
};
for (const [what, user] of Object.entries(outages)) {
  Deno.test({
    name: `when Auth ${what}, the caller hears unavailable and it is recorded`,
    sanitizeOps: false,
    sanitizeResources: false,
    async fn() {
      assertEquals(await answerWhenAuth(user), { status: 503, code: "unavailable", records: 1 });
    },
  });
}

Deno.test({
  name: "a session that Auth refuses is unauthorized, not an outage",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const refuse = () => Response.json({ code: "bad_jwt", message: "expired" }, { status: 403 });
    assertEquals(await answerWhenAuth(refuse), { status: 401, code: "unauthorized", records: 0 });
  },
});
