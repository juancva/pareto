Deno.env.set("STORAGE_REMOVE_LEFTOVERS_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.delete("ALLOWED_ORIGINS");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key","cleanup":"test-second-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { FakeTime } from "jsr:@std/testing@1/time";

import { answerWithStubbedLogs, withStubbedFetch } from "../_shared/tests/stub-fetch.ts";

const { handler } = await import("./index.ts");

const FUNCTION_URL = "http://localhost/storage-remove-leftovers";
const LEFTOVERS = "/rest/v1/rpc/get_leftover_uploads";
const LOG_EVENT = "/rest/v1/rpc/log_event";
const call = (apikey = "test-secret-key") =>
  handler(new Request(FUNCTION_URL, { method: "POST", headers: { apikey } }));

function onceThenNothing(leftovers: Record<"bucket" | "storage_path", string>[]) {
  const batches = [leftovers];
  return () => Response.json(batches.shift() ?? []);
}

const refused = {
  "no key": {},
  "the publishable key": { apikey: "test-publishable-key" },
  "a wrong key": { apikey: "test-secret-kex" },
  "an empty key": { apikey: "" },
  "the secret key as a session": { authorization: "Bearer test-secret-key" },
};
for (const [what, headers] of Object.entries(refused)) {
  Deno.test(`reads and removes nothing for ${what}`, async () => {
    await withStubbedFetch({ [LOG_EVENT]: () => Response.json(null) }, async (requests) => {
      const res = await handler(new Request(FUNCTION_URL, { method: "POST", headers }));
      assertEquals(res.status, 401);
      assertEquals(
        requests.filter(({ path }) => path !== LOG_EVENT),
        [],
      );
    });
  });
}

Deno.test("alerts to check the Vault when it refuses a secret key", async () => {
  using _aMinuteLater = new FakeTime(Date.now() + 61_000);
  const headers = { apikey: "sb_secret_revoked" };
  const { logs } = await answerWithStubbedLogs(
    handler,
    new Request(FUNCTION_URL, { method: "POST", headers }),
  );
  assertEquals(
    logs.map(({ p_source }) => p_source),
    ["storage-remove-leftovers"],
  );
  assertStringIncludes(String(logs[0]?.p_message), "check secret_key in the Vault");
});

Deno.test("refuses in silence a call without a key", async () => {
  using _twoMinutesLater = new FakeTime(Date.now() + 122_000);
  for (const headers of [refused["no key"], refused["an empty key"]]) {
    const request = new Request(FUNCTION_URL, { method: "POST", headers });
    const { response, logs } = await answerWithStubbedLogs(handler, request);
    assertEquals([response.status, logs], [401, []]);
  }
});

Deno.test("answers 500 and leaves one record when the list of leftovers fails", async () => {
  const { response, logs } = await answerWithStubbedLogs(
    handler,
    new Request(FUNCTION_URL, { method: "POST", headers: { apikey: "test-secret-key" } }),
    { [LEFTOVERS]: () => Response.json({ message: "down", code: "XX000" }, { status: 500 }) },
  );
  assertEquals(response.status, 500);
  assertEquals(
    logs.map(({ p_source, p_message }) => [p_source, p_message]),
    [["storage-remove-leftovers", "get_leftover_uploads RPC failed"]],
  );
});

Deno.test("accepts any secret key of the project, so one can be rotated", async () => {
  await withStubbedFetch({ [LEFTOVERS]: () => Response.json([]) }, async () => {
    assertEquals((await call("test-second-key")).status, 200);
  });
});

Deno.test("refuses other methods", async () => {
  assertEquals((await handler(new Request(FUNCTION_URL))).status, 405);
});

Deno.test({
  name: "lists and removes with the secret key, one request per bucket",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        [LEFTOVERS]: onceThenNothing([
          { bucket: "avatars", storage_path: "u/b.pdf" },
          { bucket: "files", storage_path: "u/a.pdf" },
          { bucket: "files", storage_path: "u/c.pdf" },
        ]),
        "/storage/v1/object/": () => Response.json([]),
      },
      async (requests) => {
        const res = await call();
        assertEquals(await res.json(), { data: { failed_buckets: [] }, error: null });
        assertEquals(
          requests.map(({ path, authorization, body }) => [path, authorization, body]),
          [
            [LEFTOVERS, "Bearer test-secret-key", "{}"],
            ["/storage/v1/object/avatars", "Bearer test-secret-key", '{"prefixes":["u/b.pdf"]}'],
            [
              "/storage/v1/object/files",
              "Bearer test-secret-key",
              '{"prefixes":["u/a.pdf","u/c.pdf"]}',
            ],
            [
              LEFTOVERS,
              "Bearer test-secret-key",
              '{"p_after_bucket":"files","p_after_path":"u/c.pdf"}',
            ],
          ],
        );
      },
    );
  },
});

Deno.test({
  name: "a bucket that fails is logged and does not stop the others",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        [LEFTOVERS]: onceThenNothing([
          { bucket: "files", storage_path: "u/a.pdf" },
          { bucket: "avatars", storage_path: "u/b.pdf" },
        ]),
        "/storage/v1/object/files": () => Response.json({ message: "down" }, { status: 500 }),
        "/storage/v1/object/avatars": () => Response.json([]),
        [LOG_EVENT]: () => Response.json(null),
      },
      async (requests, backgroundWork) => {
        const res = await call();
        assertEquals((await res.json()).data, { failed_buckets: ["files"] });
        await backgroundWork();
        const paths = requests.map(({ path }) => path);
        assertEquals(paths.includes("/storage/v1/object/avatars"), true);
        assertEquals(paths.includes(LOG_EVENT), true);
      },
    );
  },
});

async function removedPathsPerBatch(batches: (batch: number) => string[]) {
  const removed: string[][] = [];
  let batch = 0;
  await withStubbedFetch(
    {
      [LEFTOVERS]: () =>
        Response.json(batches(batch++).map((path) => ({ bucket: "files", storage_path: path }))),
      "/storage/v1/object/files": () => Response.json([]),
    },
    async (requests) => {
      assertEquals((await call()).status, 200);
      for (const { path, body } of requests) {
        if (path.startsWith("/storage/")) removed.push(JSON.parse(body).prefixes);
      }
    },
  );
  return removed;
}

Deno.test({
  name: "goes on with the next batch until one is empty",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const batches = [["a", "b"], ["c"]];
    assertEquals(await removedPathsPerBatch((batch) => batches[batch] ?? []), batches);
  },
});

Deno.test({
  name: "stops at ten batches",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    assertEquals((await removedPathsPerBatch((batch) => [`file-${batch}`])).length, 10);
  },
});
