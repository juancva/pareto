Deno.env.set("STORAGE_CREATE_UPLOAD_URL_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals, assertMatch } from "jsr:@std/assert@1";

import { FILE_UPLOAD_MAX_SIZE_BYTES } from "../_shared/storage-constants.ts";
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

const FILE_ID = "22222222-2222-4222-8222-222222222222";
const PNG = { fileName: "a.png", mimeType: "image/png", fileSize: 10 };

async function createdRow(upload: Record<string, unknown>) {
  let row: Record<string, unknown> = {};
  let authorization: string | null = null;
  let mayOverwrite = false;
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
      const signed = requests.find(({ path }) =>
        path.startsWith("/storage/v1/object/upload/sign/"),
      );
      mayOverwrite = signed?.headers.get("x-upsert") === "true";
    },
  );
  return { row, authorization, mayOverwrite };
}

Deno.test({
  name: "only the server creates the row, for the user who asked, with a path that hides the name",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const fileName = "Año nuevo ñandú.png";
    const { row, authorization } = await createdRow({ ...PNG, fileName, p_user_id: FILE_ID });

    assertEquals(authorization, "Bearer test-secret-key");
    assertEquals(row.p_user_id, USER_ID);
    assertEquals(row.p_file_name, fileName);
    assertMatch(String(row.p_storage_path), new RegExp(`^${USER_ID}/[0-9a-f-]{36}\\.png$`));
  },
});

Deno.test({
  name: "a size that is not a whole number of bytes, or is over the limit, never reaches the database",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
      },
      async () => {
        for (const fileSize of [0.5, 0, FILE_UPLOAD_MAX_SIZE_BYTES + 1]) {
          const res = await handler(signedInRequest({ ...PNG, fileSize }));
          assertEquals(res.status, 400);
          assertEquals((await res.json()).error.code, "invalid_size");
        }
      },
    );
  },
});

Deno.test({
  name: "the signed link cannot replace a file that is already there",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { mayOverwrite } = await createdRow(PNG);
    assertEquals(mayOverwrite, false);
  },
});

Deno.test({
  name: "a type that is not allowed never reaches the database",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withStubbedFetch(
      {
        "/auth/v1/user": signedInUser,
        "/rest/v1/rpc/get_my_actor_id": () => Response.json(USER_ID),
      },
      async () => {
        for (const mimeType of ["text/html", "toString", undefined]) {
          const res = await handler(signedInRequest({ ...PNG, mimeType }));
          assertEquals(res.status, 400);
          assertEquals((await res.json()).error.code, "invalid_mime");
        }
      },
    );
  },
});
