Deno.env.set("STORAGE_REMOVE_LEFTOVERS_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key","cleanup":"test-second-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals } from "jsr:@std/assert@1";

import { withStubbedFetch } from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const FUNCTION_URL = "http://localhost/storage-remove-leftovers";
const LEFTOVERS = "/rest/v1/rpc/get_leftover_uploads";
const call = (apikey = "test-secret-key") =>
  handler(new Request(FUNCTION_URL, { method: "POST", headers: { apikey } }));

const refused = {
  "no key": {},
  "the publishable key": { apikey: "test-publishable-key" },
  "a wrong key": { apikey: "test-secret-kex" },
  "an empty key": { apikey: "" },
  "the secret key as a session": { authorization: "Bearer test-secret-key" },
};
for (const [what, headers] of Object.entries(refused)) {
  Deno.test(`reads and removes nothing for ${what}`, async () => {
    await withStubbedFetch({}, async (requests) => {
      const res = await handler(new Request(FUNCTION_URL, { method: "POST", headers }));
      assertEquals(res.status, 401);
      assertEquals(requests, []);
    });
  });
}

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
        [LEFTOVERS]: () =>
          Response.json([
            { bucket: "files", storage_path: "u/a.pdf" },
            { bucket: "avatars", storage_path: "u/b.pdf" },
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
            [
              "/storage/v1/object/files",
              "Bearer test-secret-key",
              '{"prefixes":["u/a.pdf","u/c.pdf"]}',
            ],
            ["/storage/v1/object/avatars", "Bearer test-secret-key", '{"prefixes":["u/b.pdf"]}'],
            [LEFTOVERS, "Bearer test-secret-key", "{}"],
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
        [LEFTOVERS]: () =>
          Response.json([
            { bucket: "files", storage_path: "u/a.pdf" },
            { bucket: "avatars", storage_path: "u/b.pdf" },
          ]),
        "/storage/v1/object/files": () => Response.json({ message: "down" }, { status: 500 }),
        "/storage/v1/object/avatars": () => Response.json([]),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async (requests, backgroundWork) => {
        const res = await call();
        assertEquals((await res.json()).data, { failed_buckets: ["files"] });
        await backgroundWork();
        const paths = requests.map(({ path }) => path);
        assertEquals(paths.includes("/storage/v1/object/avatars"), true);
        assertEquals(paths.includes("/rest/v1/rpc/log_event"), true);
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
  name: "goes on with the next batch, and tries a file that stays only once",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const batches = [["stuck", "a"], ["stuck", "b"], ["stuck"]];
    assertEquals(await removedPathsPerBatch((batch) => batches[batch] ?? []), [
      ["stuck", "a"],
      ["b"],
    ]);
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
