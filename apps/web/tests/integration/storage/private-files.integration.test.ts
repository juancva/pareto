// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const UPLOAD = {
  fileName: "contract.pdf",
  mimeType: "application/pdf",
  fileSize: 4,
  entityType: "documents",
};

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("private files through the storage functions (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY || "unset");
  const owner = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  const stranger = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  const userIds: string[] = [];
  let ownerId: string;

  async function call(name: string, body: Record<string, unknown>, caller = owner) {
    const { data, error } = await caller.functions.invoke(name, { body });
    if (!error) return { status: 200, data: data.data };
    const response = error.context as Response;
    return { status: response.status, code: (await response.json()).error?.code };
  }

  async function signUp(client: SupabaseClient) {
    const { data, error } = await client.auth.signUp({
      email: `private-files-${randomUUID()}@example.com`,
      password: "Ab12345678.",
    });
    if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
    userIds.push(data.user.id);
    return data.user.id;
  }

  beforeAll(async () => {
    ownerId = await signUp(owner);
    await signUp(stranger);
  });

  afterAll(async () => {
    for (const id of userIds) await deleteTestUser(service, id);
  });

  it.each(["files", "temp"])("uploads, confirms and really deletes in %s", async (bucket) => {
    const created = await call("storage-create-upload-url", { ...UPLOAD, bucket });
    expect(created).toMatchObject({ status: 200 });
    const { token, path, fileId } = created.data;

    const upload = await owner.storage
      .from(bucket)
      .uploadToSignedUrl(path, token, new Blob(["test"], { type: UPLOAD.mimeType }));
    expect(upload.error).toBeNull();

    const link = { fileId, entityType: "documents", entityId: randomUUID() };
    expect(await call("storage-confirm-file", link)).toMatchObject({ status: 200 });
    expect(await call("storage-confirm-file", link)).toMatchObject({ status: 200 });
    expect((await service.storage.from(bucket).exists(path)).data).toBe(true);

    expect(await call("storage-delete-file", { fileId }, stranger)).toMatchObject({ status: 404 });
    expect((await service.storage.from(bucket).exists(path)).data).toBe(true);

    expect(await call("storage-delete-file", { fileId })).toMatchObject({ status: 200 });
    expect((await service.storage.from(bucket).exists(path)).data).toBe(false);
  });

  it("refuses every storage function to a deactivated user", async () => {
    const created = await call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
    const { fileId } = created.data;
    const { error } = await service
      .from("profiles")
      .update({ is_active: false, deactivated_at: new Date().toISOString() })
      .eq("id", ownerId);
    expect(error).toBeNull();

    const refused = { status: 403, code: "forbidden" };
    expect(await call("storage-create-upload-url", { ...UPLOAD, bucket: "files" })).toEqual(
      refused,
    );
    expect(
      await call("storage-confirm-file", {
        fileId,
        entityType: "documents",
        entityId: randomUUID(),
      }),
    ).toEqual(refused);
    expect(await call("storage-delete-file", { fileId })).toEqual(refused);
  });
});
