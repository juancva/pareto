Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import {
  answerWithStubbedLogs,
  type FetchRoutes,
  fakeUserJwt,
  refusedByTheCallLimit,
  withStubbedFetch,
} from "./stub-fetch.ts";

const { userEndpoint } = await import("./user-endpoint.ts");

const endpoint = (name: string) =>
  userEndpoint(name, (call) => Promise.resolve(call.ok("reached")));

const URL = "http://localhost/test";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const authorization = `Bearer ${fakeUserJwt(USER_ID)}`;
const signedIn = () => new Request(URL, { method: "POST", headers: { authorization } });

Deno.test("a preflight, another method and a call without a session never reach Auth", async () => {
  const requests = [
    { method: "OPTIONS" },
    { method: "GET" },
    { method: "POST", body: "{}" },
    { method: "POST", headers: { authorization: "Basic abc" } },
  ];
  await withStubbedFetch({}, async (sent) => {
    const answers = await Promise.all(
      requests.map((init) => endpoint("refusals")(new Request(URL, init))),
    );
    assertEquals(
      answers.map(({ status }) => status),
      [204, 405, 401, 401],
    );
    assertEquals(sent, []);
  });
});

Deno.test({
  name: "a session without an app user is forbidden, unless the app user could not be read",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const answerWith = async (actor: Response) => {
      const { response, logs } = await answerWithStubbedLogs(endpoint("actor"), signedIn(), {
        "/auth/v1/user": () => Response.json({ id: USER_ID, aud: "authenticated" }),
        "/rest/v1/rpc/get_my_actor_id": () => actor,
      });
      return [response.status, logs.length];
    };
    assertEquals(await answerWith(Response.json(null)), [403, 0]);
    assertEquals(await answerWith(Response.json(USER_ID)), [200, 0]);
    const down = Response.json({ message: "database is down" }, { status: 500 });
    assertEquals(await answerWith(down), [503, 1]);
  },
});

Deno.test(
  "a caller over the limit of the Data API hears when to come back, and nobody is alerted",
  async () => {
    const request = new Request(URL, {
      method: "POST",
      headers: { authorization, origin: "http://localhost:3000" },
    });
    const { response, logs } = await answerWithStubbedLogs(endpoint("over-limit"), request, {
      "/auth/v1/user": () => Response.json({ id: USER_ID, aud: "authenticated" }),
      "/rest/v1/rpc/get_my_actor_id": () => refusedByTheCallLimit(17),
    });
    assertEquals([response.status, response.headers.get("retry-after")], [429, "17"]);
    assertEquals(response.headers.get("access-control-expose-headers"), "Retry-After");
    assertEquals((await response.json()).error.code, "rate_limit_exceeded");
    assertEquals(logs, []);
  },
);

Deno.test({
  name: "an unexpected error is recorded, and the caller never sees its text",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const broken = userEndpoint("broken", () => Promise.reject(new Error("raw sql text")));
    const { response, logs } = await answerWithStubbedLogs(broken, signedIn(), {
      "/auth/v1/user": () => Response.json({ id: USER_ID, aud: "authenticated" }),
      "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
    });
    assertEquals(response.status, 500);
    assertEquals((await response.text()).includes("raw sql text"), false);
    assertEquals(logs.length, 1);
    assertStringIncludes(JSON.stringify(logs), "raw sql text");
  },
});

const outages: Record<string, FetchRoutes[string]> = {
  "answers 503": () => new Response("down", { status: 503 }),
  "answers 500": () => Response.json({ message: "database is down" }, { status: 500 }),
  "cannot be reached": () => {
    throw new TypeError("connection refused");
  },
};
for (const [what, user] of Object.entries(outages)) {
  Deno.test({
    name: `when Auth ${what}, every caller hears unavailable and it is recorded once a minute`,
    sanitizeOps: false,
    sanitizeResources: false,
    async fn() {
      const handler = endpoint(what);
      for (const records of [1, 0]) {
        const answer = await answerWithStubbedLogs(handler, signedIn(), { "/auth/v1/user": user });
        assertEquals(answer.response.status, 503);
        assertEquals((await answer.response.json()).error.code, "unavailable");
        assertEquals(answer.logs.length, records);
      }
    },
  });
}

Deno.test({
  name: "a session that Auth refuses is unauthorized, not an outage",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { response, logs } = await answerWithStubbedLogs(endpoint("refused"), signedIn(), {
      "/auth/v1/user": () =>
        Response.json({ code: "bad_jwt", message: "expired" }, { status: 403 }),
    });
    assertEquals(response.status, 401);
    assertEquals((await response.json()).error.code, "unauthorized");
    assertEquals(logs, []);
  },
});
