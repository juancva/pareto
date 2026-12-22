Deno.env.set("STORAGE_REMOVE_LEFTOVERS_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

import { withStubbedFetch } from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const FUNCTION_URL = "http://localhost/storage-remove-leftovers";
const LEFTOVERS = "/rest/v1/rpc/get_leftover_uploads";
const call = (authorization = "Bearer key-of-the-caller") =>
  handler(new Request(FUNCTION_URL, { method: "POST", headers: { authorization } }));

Deno.test("needs a caller", async () => {
  const res = await handler(new Request(FUNCTION_URL, { method: "POST" }));
  assertEquals(res.status, 401);
});

Deno.test("refuses other methods", async () => {
  assertEquals((await handler(new Request(FUNCTION_URL))).status, 405);
});

Deno.test({
  name: "lists and removes with the caller's own key, one request per bucket",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        [LEFTOVERS]: () =>
          Response.json([
            { bucket: "files", storage_path: "u/a.pdf" },
            { bucket: "temp", storage_path: "u/b.pdf" },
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
            [LEFTOVERS, "Bearer key-of-the-caller", "{}"],
            [
              "/storage/v1/object/files",
              "Bearer key-of-the-caller",
              '{"prefixes":["u/a.pdf","u/c.pdf"]}',
            ],
            ["/storage/v1/object/temp", "Bearer key-of-the-caller", '{"prefixes":["u/b.pdf"]}'],
            [LEFTOVERS, "Bearer key-of-the-caller", "{}"],
          ],
        );
      },
    );
  },
});

Deno.test({
  name: "removes nothing for a caller the database refuses",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      { [LEFTOVERS]: () => Response.json({ code: "42501", message: "denied" }, { status: 403 }) },
      async (requests) => {
        assertEquals((await call()).status, 403);
        assertEquals(requests.length, 1);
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
            { bucket: "temp", storage_path: "u/b.pdf" },
          ]),
        "/storage/v1/object/files": () => Response.json({ message: "down" }, { status: 500 }),
        "/storage/v1/object/temp": () => Response.json([]),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async (requests, backgroundWork) => {
        const res = await call();
        assertEquals((await res.json()).data, { failed_buckets: ["files"] });
        await backgroundWork();
        const paths = requests.map(({ path }) => path);
        assertEquals(paths.includes("/storage/v1/object/temp"), true);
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
