// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { updateMyProfile } from "@/tests/utils/versioned-edits";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const CONTENT = "%PDF";
const UPLOAD = {
  fileName: "Año 1 (versión final).pdf",
  mimeType: "application/pdf",
  fileSize: CONTENT.length,
  entityType: "documents",
};

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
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
      password: "Password123!",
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
    expect(fileId).toMatch(/^file_/);
    await putObject(bucket, created.data, CONTENT);

    const link = linkTo(fileId);
    const unknownId = randomUUID();
    const missing = await call("storage-confirm-file", { ...link, fileId: unknownId }, stranger);
    expect(missing).toEqual({ status: 404, code: "not_found" });
    expect(await call("storage-confirm-file", link, stranger)).toEqual(missing);
    const confirmDirectly = (id: string) =>
      stranger.rpc("confirm_user_file", {
        p_file_id: id,
        p_entity_type: link.entityType,
        p_entity_id: link.entityId,
      });
    const absent = await confirmDirectly(unknownId);
    expect(absent.error?.code).toBe("P0002");
    expect(await confirmDirectly(fileId.slice("file_".length))).toEqual(absent);
    expect(await call("storage-confirm-file", link)).toMatchObject({ status: 200 });
    expect(await call("storage-confirm-file", link)).toMatchObject({ status: 200 });

    const row = await owner
      .from("user_files")
      .select()
      .eq("id", fileId.slice("file_".length))
      .single();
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

  describe("the daily cleanup", () => {
    const GATEWAY_INSIDE_DOCKER = "http://api.supabase.internal:8000";
    const isStored = async (bucket: string, path: string) =>
      (await service.storage.from(bucket).exists(path)).data;

    function makeADayOld(folder: string) {
      runSqlLocally(
        `update storage.objects set created_at = now() - interval '25 hours' where name like '${folder}/%'`,
      );
    }

    async function runScheduledStepUntilGone(objects: [bucket: string, path: string][]) {
      const command = runSqlLocally(
        "select command from cron.job where jobname = 'cleanup-orphan-user-files' and active",
      );
      runSqlLocally(command);
      const remaining = async () => {
        const stored = await Promise.all(objects.map((object) => isStored(...object)));
        return objects.filter((_, index) => stored[index]);
      };
      const isGone = await vi
        .waitUntil(async () => (await remaining()).length === 0, { timeout: 30_000, interval: 500 })
        .catch(() => false);
      const answers = isGone
        ? ""
        : runSqlLocally(
            "select status_code, error_msg, content from net._http_response order by id desc limit 3",
          );
      expect({ remaining: await remaining(), answers }).toEqual({ remaining: [], answers: "" });
    }

    const SECRET_NAMES = "('project_url', 'secret_key')";
    let previousSecrets: Record<string, string>;

    function setSecrets(secrets: Record<string, string | undefined>) {
      const quoted = (value = "") => `'${value.replaceAll("'", "''")}'`;
      const creations = Object.entries(secrets).map(
        ([name, value]) => `select vault.create_secret(${quoted(value)}, ${quoted(name)});`,
      );
      runSqlLocally(
        `begin; delete from vault.secrets where name in ${SECRET_NAMES}; ${creations.join(" ")} commit;`,
      );
    }

    beforeAll(() => {
      previousSecrets = JSON.parse(
        runSqlLocally(
          `select coalesce(json_object_agg(name, decrypted_secret), '{}')
           from vault.decrypted_secrets where name in ${SECRET_NAMES}`,
        ),
      );
      setSecrets({
        project_url: GATEWAY_INSIDE_DOCKER,
        secret_key: process.env.SUPABASE_SERVICE_ROLE_KEY,
      });
    });

    afterAll(() => setSecrets(previousSecrets));

    it("removes from storage what no live row uses, and only for the server", async () => {
      const request = () => call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
      const [abandoned, deleted, kept] = [await request(), await request(), await request()];
      const pathOf = ({ data }: { data?: { path: string } }) => data?.path ?? "";
      const paths = [pathOf(abandoned), pathOf(deleted), pathOf(kept)] as const;
      pathsToRemove.push(...paths);

      await putObject("files", abandoned.data, CONTENT);
      const { error: ageError } = await service
        .from("user_files")
        .update({ created_at: new Date(Date.now() - 25 * 3_600_000).toISOString() })
        .eq("id", abandoned.data.fileId.slice("file_".length));
      expect(ageError).toBeNull();

      expect(await call("storage-delete-file", { fileId: deleted.data.fileId })).toMatchObject({
        status: 200,
      });
      await putObject("files", deleted.data, CONTENT);

      await putObject("files", kept.data, CONTENT);
      expect(await call("storage-confirm-file", linkTo(kept.data.fileId))).toMatchObject({
        status: 200,
      });
      makeADayOld(ownerId);

      expect(await call("storage-remove-leftovers", {})).toEqual({
        status: 401,
        code: "unauthorized",
      });
      expect(await Promise.all(paths.map((path) => isStored("files", path)))).toEqual([
        true,
        true,
        true,
      ]);

      await runScheduledStepUntilGone([
        ["files", paths[0]],
        ["files", paths[1]],
      ]);
      expect(await isStored("files", paths[2])).toBe(true);
    }, 60_000);

    it("removes the photos that a profile no longer uses, and keeps the saved one", async () => {
      const upload = async () => {
        const path = `${ownerId}/${randomUUID()}.webp`;
        const { error } = await owner.storage
          .from("avatars")
          .upload(path, new Blob(["x"], { type: "image/webp" }));
        expect(error).toBeNull();
        return path;
      };
      const [saved, unused] = [await upload(), await upload()];
      const { error } = await updateMyProfile(owner, { p_avatar_url: saved });
      expect(error).toBeNull();
      makeADayOld(ownerId);
      const recent = await upload();

      await runScheduledStepUntilGone([["avatars", unused]]);
      expect([await isStored("avatars", saved), await isStored("avatars", recent)]).toEqual([
        true,
        true,
      ]);

      const withVersion = await updateMyProfile(owner, { p_avatar_url: `${saved}?v=1` });
      expect(withVersion.error).toBeNull();
      const { data: leftovers } = await service.rpc("get_leftover_uploads");
      expect(leftovers?.map((file: { storage_path: string }) => file.storage_path)).not.toContain(
        saved,
      );
      await service.storage.from("avatars").remove([saved, recent]);
    }, 60_000);

    it("leaves no file and no photo of a deleted user", async () => {
      const leaving = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
      const leavingId = await signUp(leaving);
      const photo = `${leavingId}/${randomUUID()}.webp`;
      const uploaded = await leaving.storage
        .from("avatars")
        .upload(photo, new Blob(["x"], { type: "image/webp" }));
      expect(uploaded.error).toBeNull();
      const created = await call(
        "storage-create-upload-url",
        { ...UPLOAD, bucket: "files" },
        leaving,
      );
      const document = created.data.path as string;
      await putObject("files", created.data, CONTENT);
      const link = linkTo(created.data.fileId);
      expect(await call("storage-confirm-file", link, leaving)).toMatchObject({ status: 200 });

      await deleteTestUser(service, leavingId);
      userIds.splice(userIds.indexOf(leavingId), 1);
      expect([await isStored("avatars", photo), await isStored("files", document)]).toEqual([
        true,
        true,
      ]);

      makeADayOld(leavingId);
      await runScheduledStepUntilGone([
        ["avatars", photo],
        ["files", document],
      ]);
    }, 60_000);
  });

  it("prevents another member from listing or replacing the owner’s photos", async () => {
    const photo = `${ownerId}/${randomUUID()}.webp`;
    const uploaded = await owner.storage
      .from("avatars")
      .upload(photo, new Blob(["x"], { type: "image/webp" }));
    expect(uploaded.error).toBeNull();

    const listedBy = async (client: SupabaseClient, folder: string) =>
      (await client.storage.from("avatars").list(folder)).data?.map(({ name }) => name);
    expect(await listedBy(owner, ownerId)).toContain(photo.split("/")[1]);
    expect(await listedBy(stranger, ownerId)).toEqual([]);
    expect(await listedBy(stranger, "")).not.toContain(ownerId);
    const overwrite = await stranger.storage
      .from("avatars")
      .upload(photo, new Blob(["changed"], { type: "image/webp" }), { upsert: true });
    expect(overwrite.error).toMatchObject({ statusCode: "403" });
    const saved = await owner.storage.from("avatars").download(photo);
    expect(await saved.data?.text()).toBe("x");
    await service.storage.from("avatars").remove([photo]);
  });

  it("stops logging uploads that one user reports without end", async () => {
    const strangerId = userIds[1];
    const report = () =>
      stranger.rpc("log_storage_integration", { p_operation: "avatar_upload", p_success: false });
    for (let call = 0; call < 12; call += 1) expect((await report()).error).toBeNull();
    const logged = await service
      .from("integration_logs")
      .select("id")
      .eq("request_summary", `avatar_upload uid=${strangerId}`);
    expect(logged.data).toHaveLength(10);
  });

  it("refuses a row that points outside its owner's folder", async () => {
    for (const target of [
      { bucket: "avatars", storage_path: `${userIds[1]}/photo.webp` },
      { bucket: "app-assets", storage_path: "logo.png" },
      { bucket: "files", storage_path: `${userIds[1]}/documents/a.pdf` },
    ]) {
      const { error } = await service.from("user_files").insert({
        user_id: ownerId,
        file_name: UPLOAD.fileName,
        file_size: UPLOAD.fileSize,
        mime_type: UPLOAD.mimeType,
        ...target,
      });
      expect(error?.code).toBe("23514");
    }
  });

  it("refuses a deleted file to its owner before the cleanup removes it", async () => {
    const created = await call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
    const { fileId, path } = created.data;
    pathsToRemove.push(path);
    await putObject("files", created.data, CONTENT);
    const download = () => owner.storage.from("files").download(path);
    expect((await download()).error).toBeNull();

    const { error } = await service
      .from("user_files")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", fileId.slice("file_".length));
    expect(error).toBeNull();

    expect((await download()).data).toBeNull();
  });

  it("refuses every storage function and every private file to a deactivated user", async () => {
    const created = await call("storage-create-upload-url", { ...UPLOAD, bucket: "files" });
    const { fileId, path } = created.data;
    pathsToRemove.push(path);
    await putObject("files", created.data, CONTENT);
    const readable = async () => ({
      rows: (await owner.from("user_files").select("id").eq("id", fileId.slice("file_".length)))
        .data?.length,
      object: (await owner.storage.from("files").download(path)).data !== null,
    });
    expect(await readable()).toEqual({ rows: 1, object: true });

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
    expect(await readable()).toEqual({ rows: 0, object: false });
  });
});
