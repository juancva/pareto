// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const CONTENT = "%PDF";
const UPLOAD = {
  fileName: "Año 1 (versión final).pdf",
  mimeType: "application/pdf",
  fileSize: CONTENT.length,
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
  const pathsToRemove: string[] = [];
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
    await service.storage.from("files").remove(pathsToRemove);
    for (const id of userIds) await deleteTestUser(service, id);
  });

  async function putObject(
    bucket: string,
    created: { path: string; token: string },
    bytes: string,
  ) {
    const { error } = await owner.storage
      .from(bucket)
      .uploadToSignedUrl(created.path, created.token, new Blob([bytes], { type: UPLOAD.mimeType }));
    expect(error).toBeNull();
  }

  const linkTo = (fileId: string) => ({
    fileId,
    entityType: "documents",
    entityId: randomUUID(),
  });

  it.each(["files", "temp"])("uploads, confirms and really deletes in %s", async (bucket) => {
    const created = await call("storage-create-upload-url", { ...UPLOAD, bucket });
    expect(created).toMatchObject({ status: 200 });
    const { path, fileId } = created.data;
    await putObject(bucket, created.data, CONTENT);

    const link = linkTo(fileId);
    expect(await call("storage-confirm-file", link)).toMatchObject({ status: 200 });
    expect(await call("storage-confirm-file", link)).toMatchObject({ status: 200 });

    const row = await owner.from("user_files").select().eq("id", fileId).single();
    expect(row.data).toMatchObject({
      file_name: UPLOAD.fileName,
      storage_path: path,
      is_confirmed: true,
      entity_id: link.entityId,
    });
    const stored = await owner.storage.from(bucket).download(row.data.storage_path);
    expect(await stored.data?.text()).toBe(CONTENT);

    expect(await call("storage-delete-file", { fileId }, stranger)).toMatchObject({ status: 404 });
    expect((await service.storage.from(bucket).exists(path)).data).toBe(true);

    expect(await call("storage-delete-file", { fileId })).toMatchObject({ status: 200 });
    expect((await service.storage.from(bucket).exists(path)).data).toBe(false);
  });

  it("does not confirm a file until storage holds what was announced", async () => {
    const incomplete = { status: 409, code: "upload_incomplete" };
    const missing = await call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
    expect(await call("storage-confirm-file", linkTo(missing.data.fileId))).toEqual(incomplete);

    const other = await call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
    pathsToRemove.push(other.data.path);
    await putObject("files", other.data, `${CONTENT} and more`);
    expect(await call("storage-confirm-file", linkTo(other.data.fileId))).toEqual(incomplete);
  });

  it("links the file to one record when two confirmations arrive at once", async () => {
    for (let round = 0; round < 10; round += 1) {
      const path = `${ownerId}/documents/${randomUUID()}.pdf`;
      pathsToRemove.push(path);
      const file = new Blob([CONTENT], { type: UPLOAD.mimeType });
      expect((await service.storage.from("files").upload(path, file)).error).toBeNull();
      const created = await service.rpc("create_user_file", {
        p_user_id: ownerId,
        p_bucket: "files",
        p_storage_path: path,
        p_file_name: UPLOAD.fileName,
        p_file_size: UPLOAD.fileSize,
        p_mime_type: UPLOAD.mimeType,
      });
      const fileId = created.data.file_id;
      const records = [randomUUID(), randomUUID()];

      const answers = await Promise.all(
        records.map((record) =>
          owner.rpc("confirm_user_file", {
            p_file_id: fileId,
            p_entity_type: "documents",
            p_entity_id: record,
          }),
        ),
      );

      expect(answers.map(({ error }) => error?.code ?? "confirmed").sort()).toEqual([
        "40001",
        "confirmed",
      ]);
      const winner = records[answers.findIndex(({ error }) => !error)];
      const { data: row } = await owner.from("user_files").select().eq("id", fileId).single();
      expect(row.entity_id).toBe(winner);
    }
  });

  it("removes from storage what no live row uses, and only for the server", async () => {
    const request = () => call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
    const [abandoned, deleted, kept] = [await request(), await request(), await request()];
    const paths = [abandoned, deleted, kept].map(({ data }) => data.path as string);
    pathsToRemove.push(...paths);

    await putObject("files", abandoned.data, CONTENT);
    const { error: ageError } = await service
      .from("user_files")
      .update({ created_at: new Date(Date.now() - 25 * 3_600_000).toISOString() })
      .eq("id", abandoned.data.fileId);
    expect(ageError).toBeNull();

    expect(await call("storage-delete-file", { fileId: deleted.data.fileId })).toMatchObject({
      status: 200,
    });
    await putObject("files", deleted.data, CONTENT);

    await putObject("files", kept.data, CONTENT);
    expect(await call("storage-confirm-file", linkTo(kept.data.fileId))).toMatchObject({
      status: 200,
    });

    const stored = () =>
      Promise.all(
        paths.map(async (path) => (await service.storage.from("files").exists(path)).data),
      );
    expect(await stored()).toEqual([true, true, true]);

    expect((await service.rpc("cleanup_orphan_user_files")).error).toBeNull();
    expect(await call("storage-remove-leftovers", {})).toEqual({ status: 403, code: "forbidden" });
    expect(await stored()).toEqual([true, true, true]);

    expect(await call("storage-remove-leftovers", {}, service)).toEqual({
      status: 200,
      data: { failed_buckets: [] },
    });
    expect(await stored()).toEqual([false, false, true]);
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
