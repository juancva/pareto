Deno.env.set("STORAGE_CREATE_UPLOAD_URL_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertMatch } from "jsr:@std/assert@1";

import { fakeUserJwt, withStubbedFetch } from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const URL = "http://localhost/storage-create-upload-url";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const LOGIN_ID = "33333333-3333-4333-8333-333333333333";
const USER_JWT = fakeUserJwt(LOGIN_ID);
const signedInUser = () => Response.json({ id: LOGIN_ID, aud: "authenticated" });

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

Deno.test({
  name: "the shared admin client never takes on the caller's session",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
        "/rest/v1/rpc/create_user_file": () =>
          Response.json({ code: "XX000", message: "boom" }, { status: 500 }),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async (requests, backgroundWork) => {
        const res = await handler(
          signedInRequest({
            fileName: "a.png",
            mimeType: "image/png",
            fileSize: 10,
          }),
        );
        await backgroundWork();

        assertEquals(res.status, 500);
        const errorLogs = requests.filter(({ path }) => path === "/rest/v1/rpc/log_event");
        assertEquals(
          errorLogs.map(({ authorization }) => authorization),
          ["Bearer test-secret-key"],
        );
      },
    );
  },
});

const FILE_ID = "22222222-2222-4222-8222-222222222222";
const PNG = { fileName: "a.png", mimeType: "image/png", fileSize: 10 };

async function createdRow(upload: Record<string, unknown>) {
  let row: Record<string, unknown> = {};
  let authorization: string | null = null;
  await withStubbedFetch(
    {
      "/auth/v1/user": signedInUser,
      "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
      "/rest/v1/rpc/create_user_file": () => Response.json({ file_id: FILE_ID }),
      "/storage/v1/object/upload/sign/": () => Response.json({ url: "/signed?token=tok" }),
    },
    async (requests) => {
      const res = await handler(signedInRequest(upload));
      assertEquals(res.status, 200);
      const created = requests.find(({ path }) => path === "/rest/v1/rpc/create_user_file");
      row = JSON.parse(created?.body ?? "{}");
      authorization = created?.authorization ?? null;
    },
  );
  return { row, authorization };
}

Deno.test({
  name: "only the server creates the row, in the name of the user who asked",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { row, authorization } = await createdRow({ ...PNG, p_user_id: FILE_ID });

    assertEquals(authorization, "Bearer test-secret-key");
    assertEquals(row.p_user_id, USER_ID);
  },
});

Deno.test({
  name: "the row keeps the original name and the path never contains it",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const fileName = "Año nuevo ñandú.png";
    const { row } = await createdRow({ ...PNG, fileName });

    assertEquals(row.p_file_name, fileName);
    assertMatch(String(row.p_storage_path), new RegExp(`^${USER_ID}/[0-9a-f-]{36}\\.png$`));
  },
});

Deno.test({
  name: "a size that is not a whole number of bytes returns 400",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
        "/rest/v1/rpc/create_user_file": () =>
          Response.json({ code: "22P02", message: "invalid bigint" }, { status: 400 }),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async () => {
        const res = await handler(signedInRequest({ ...PNG, fileSize: 0.5 }));
        assertEquals(res.status, 400);
        assertEquals((await res.json()).error.code, "invalid_size");
      },
    );
  },
});
