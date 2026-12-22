Deno.env.set("STORAGE_CREATE_UPLOAD_URL_TEST", "1");
Deno.env.set("ENV", "development");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

import { fakeUserJwt, withStubbedFetch } from "../_shared/stub-fetch.ts";

const { handler } = await import("./index.ts");

const URL = "http://localhost/storage-create-upload-url";

const USER_ID = "11111111-1111-4111-8111-111111111111";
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
    const res = await handler(
      new Request(URL, {
        method: "POST",
        headers: { authorization: "Bearer not-a-real-jwt" },
        body: "{}",
      }),
    );
    assertEquals(res.status, 401);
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
        "/rest/v1/rpc/create_user_file": () =>
          Response.json({ code: "XX000", message: "boom" }, { status: 500 }),
        "/rest/v1/rpc/log_event": () => Response.json(null),
      },
      async (requests) => {
        const res = await handler(
          signedInRequest({
            bucket: "files",
            fileName: "a.png",
            mimeType: "image/png",
            fileSize: 10,
          }),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));

        assertEquals(res.status, 500);
        const errorLogs = requests.filter(({ path }) => path === "/rest/v1/rpc/log_event");
        assertEquals(
          errorLogs.map(({ authorization }) => authorization),
          ["Bearer test-service-role-key"],
        );
      },
    );
  },
});
