Deno.env.set("STORAGE_DELETE_FILE_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals } from "jsr:@std/assert@1";

import { fakeUserJwt, withStubbedFetch } from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const URL = "http://localhost/storage-delete-file";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const FILE_ID = "22222222-2222-4222-8222-222222222222";
const USER_JWT = fakeUserJwt(USER_ID);
const signedInUser = () => Response.json({ id: USER_ID, aud: "authenticated" });

function signedInRequest(body: unknown): Request {
  return new Request(URL, {
    method: "POST",
    headers: { authorization: `Bearer ${USER_JWT}` },
    body: JSON.stringify(body),
  });
}

Deno.test("OPTIONS preflight returns 204", async () => {
  const res = await handler(new Request(URL, { method: "OPTIONS" }));
  assertEquals(res.status, 204);
  await res.body?.cancel();
});

Deno.test("non-POST method returns 405", async () => {
  const res = await handler(new Request(URL, { method: "GET" }));
  assertEquals(res.status, 405);
  await res.text();
});

Deno.test("missing Authorization header returns 401", async () => {
  const res = await handler(new Request(URL, { method: "POST", body: "{}" }));
  assertEquals(res.status, 401);
});

Deno.test({
  name: "invalid bearer token returns 401",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const refuse = () => Response.json({ code: "bad_jwt", message: "bad" }, { status: 403 });
    await withStubbedFetch({ "/auth/v1/user": refuse }, async () => {
      const res = await handler(
        new Request(URL, {
          method: "POST",
          headers: { authorization: "Bearer not-a-real-jwt" },
          body: "{}",
        }),
      );
      assertEquals(res.status, 401);
    });
  },
});

const deletedRow = () =>
  Response.json({ deleted: true, bucket: "files", storage_path: `${USER_ID}/a.png` });

Deno.test({
  name: "a malformed file id gets the same answer as an id that does not exist",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
        "/rest/v1/rpc/soft_delete_user_file": () =>
          Response.json({ code: "P0002", message: "missing" }, { status: 404 }),
      },
      async () => {
        const malformed = await handler(signedInRequest({ fileId: "not-a-uuid" }));
        const missing = await handler(signedInRequest({ fileId: FILE_ID }));

        assertEquals(malformed.status, 404);
        assertEquals(missing.status, 404);
        assertEquals(await malformed.json(), await missing.json());
      },
    );
  },
});

Deno.test({
  name: "the row is hidden before the object is removed, so a storage failure still deletes",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
        "/rest/v1/rpc/soft_delete_user_file": deletedRow,
        "/storage/v1/object/": () => Response.json({ message: "storage is down" }, { status: 500 }),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async (requests) => {
        const res = await handler(signedInRequest({ fileId: FILE_ID }));

        assertEquals(res.status, 200);
        const deletionSteps = requests
          .map(({ path }) => path)
          .filter((path) => path.includes("soft_delete_user_file") || path.includes("/storage/"));
        assertEquals(deletionSteps, [
          "/rest/v1/rpc/soft_delete_user_file",
          "/storage/v1/object/files",
        ]);
      },
    );
  },
});

Deno.test({
  name: "the shared admin client never takes on the caller's session",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
        "/rest/v1/rpc/soft_delete_user_file": deletedRow,
        "/storage/v1/object/": () => Response.json([]),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async (requests, backgroundWork) => {
        await handler(signedInRequest({ fileId: FILE_ID }));
        await backgroundWork();

        const audit = requests.filter(({ path }) => path === "/rest/v1/rpc/log_event");
        assertEquals(
          audit.map(({ authorization }) => authorization),
          ["Bearer test-secret-key"],
        );
      },
    );
  },
});
