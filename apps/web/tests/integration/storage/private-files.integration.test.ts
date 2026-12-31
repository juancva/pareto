import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { updateMyProfile } from "@/tests/utils/versioned-edits";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { setProfile } from "@/tests/utils/test-person";
import { letTheDatabaseCallEdgeFunctions, whileTheVaultIsEmpty } from "@/tests/utils/vault";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const CONTENT = "%PDF";
const UPLOAD = {
  fileName: "Año 1 (versión final).pdf",
  mimeType: "application/pdf",
  fileSize: CONTENT.length,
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

  async function confirm(fileId: string, caller = owner) {
    const { data, error } = await caller.rpc("confirm_user_file", { p_file_id: fileId });
    return error ? error.code : data.confirmed && "confirmed";
  }

  async function signUp(client: SupabaseClient) {
    const { data, error } = await client.auth.signUp({
      email: `private-files-${randomUUID()}@example.test`,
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

  async function putObject(created: { path: string; token: string }, bytes: string) {
    const { error } = await owner.storage
      .from("files")
      .uploadToSignedUrl(created.path, created.token, new Blob([bytes], { type: UPLOAD.mimeType }));
    expect(error).toBeNull();
  }

  it("uploads, confirms and really deletes a file", async () => {
    const created = await call("storage-create-upload-url", UPLOAD);
    expect(created).toMatchObject({ status: 200 });
    const { path, fileId } = created.data;
    await putObject(created.data, CONTENT);

    const unknownId = randomUUID();
    const missing = await confirm(unknownId, stranger);
    expect(missing).toBe("P0002");
    expect(await confirm(fileId, stranger)).toBe(missing);
    expect(await confirm(fileId)).toBe("confirmed");
    expect(await confirm(fileId)).toBe("confirmed");

    const row = await owner.from("user_files").select().eq("id", fileId).single();
    expect(row.data).toMatchObject({
      file_name: UPLOAD.fileName,
      storage_path: path,
      confirmed_at: expect.any(String),
    });
    const stored = await owner.storage.from("files").download(row.data.storage_path);
    expect(await stored.data?.text()).toBe(CONTENT);
    expect((await stranger.from("user_files").select("id").eq("id", fileId)).data).toEqual([]);
    expect((await stranger.storage.from("files").download(path)).data).toBeNull();

    expect(await call("storage-delete-file", { fileId }, stranger)).toMatchObject({ status: 404 });
    expect((await service.storage.from("files").exists(path)).data).toBe(true);

    expect(await call("storage-delete-file", { fileId })).toMatchObject({ status: 200 });
    expect((await service.storage.from("files").exists(path)).data).toBe(false);
  });

  it("neither confirms nor hands over a file until storage holds what was announced", async () => {
    const INCOMPLETE = "55000";
    const missing = await call("storage-create-upload-url", UPLOAD);
    expect(await confirm(missing.data.fileId)).toBe(INCOMPLETE);

    const other = await call("storage-create-upload-url", UPLOAD);
    pathsToRemove.push(other.data.path);
    await putObject(other.data, `${CONTENT} and more`);
    expect(await confirm(other.data.fileId)).toBe(INCOMPLETE);
    const read = await owner.storage.from("files").download(other.data.path);
    expect(read.error).not.toBeNull();
  });

  it("confirms a file once when two confirmations arrive at once", async () => {
    const created = await call("storage-create-upload-url", UPLOAD);
    const { fileId, path } = created.data;
    pathsToRemove.push(path);
    await putObject(created.data, CONTENT);

    const answers = await Promise.all([confirm(fileId), confirm(fileId)]);

    expect(answers).toEqual(["confirmed", "confirmed"]);
    const { data: row } = await owner.from("user_files").select().eq("id", fileId).single();
    expect(row).toMatchObject({ confirmed_at: expect.any(String), storage_path: path });
  });

  describe("the daily cleanup", () => {
    const isStored = async (bucket: string, path: string) =>
      (await service.storage.from(bucket).exists(path)).data;

    function makeADayOld(folder: string) {
      runSqlLocally(
        `update storage.objects set created_at = now() - interval '25 hours' where name like '${folder}/%'`,
      );
    }

    const runScheduledStep = () =>
      runSqlLocally(
        runSqlLocally(
          "select command from cron.job where jobname = 'cleanup-orphan-user-files' and active",
        ),
      );

    async function abandonAnUpload() {
      const { data } = await call("storage-create-upload-url", UPLOAD);
      pathsToRemove.push(data.path);
      await putObject(data, CONTENT);
      const { error } = await service
        .from("user_files")
        .update({ created_at: new Date(Date.now() - 25 * 3_600_000).toISOString() })
        .eq("id", data.fileId);
      expect(error).toBeNull();
      return data as { fileId: string; path: string };
    }

    async function runScheduledStepUntilGone(objects: [bucket: string, path: string][]) {
      runScheduledStep();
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

    let restoreVault: () => void;
    beforeAll(() => {
      restoreVault = letTheDatabaseCallEdgeFunctions();
    });
    afterAll(() => restoreVault());

    it("removes from storage what no live row uses, and only for the server", async () => {
      const request = () => call("storage-create-upload-url", UPLOAD);
      const [abandoned, deleted, kept] = [
        await abandonAnUpload(),
        await request(),
        await request(),
      ];
      const paths: string[] = [abandoned.path, deleted.data.path, kept.data.path];
      pathsToRemove.push(deleted.data.path, kept.data.path);

      expect(await call("storage-delete-file", { fileId: deleted.data.fileId })).toMatchObject({
        status: 200,
      });
      await putObject(deleted.data, CONTENT);

      await putObject(kept.data, CONTENT);
      expect(await confirm(kept.data.fileId)).toBe("confirmed");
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
        ["files", abandoned.path],
        ["files", deleted.data.path],
      ]);
      expect(await isStored("files", kept.data.path)).toBe(true);
    }, 60_000);

    it("marks an abandoned upload as deleted when the Vault is empty, and records why its file stays", async () => {
      const { fileId, path } = await abandonAnUpload();
      makeADayOld(ownerId);
      const since = runSqlLocally("select coalesce(max(id), 0) from public.system_logs");
      await whileTheVaultIsEmpty(async () => void runScheduledStep());

      const { data: file } = await service.from("user_files").select().eq("id", fileId).single();
      expect(file).toMatchObject({ deleted_at: expect.any(String) });
      expect(await isStored("files", path)).toBe(true);
      const { data: failures } = await service
        .from("system_logs")
        .select("level, message, context")
        .eq("source", "cleanup_orphan_user_files")
        .gt("id", since);
      expect(failures).toEqual([
        {
          level: "error",
          message: "Leftover uploads stay in storage",
          context: { error: "P0001 the Vault secrets project_url and secret_key are missing" },
        },
      ]);
    });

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
      expect(withVersion.error?.code, "the cleanup compares whole paths").toBe("22023");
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
      const created = await call("storage-create-upload-url", UPLOAD, leaving);
      const document = created.data.path as string;
      await putObject(created.data, CONTENT);
      const { fileId } = created.data;
      expect(await confirm(fileId, leaving)).toBe("confirmed");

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
    const created = await call("storage-create-upload-url", UPLOAD);
    const { fileId, path } = created.data;
    pathsToRemove.push(path);
    await putObject(created.data, CONTENT);
    expect(await confirm(fileId)).toBe("confirmed");
    const download = () => owner.storage.from("files").download(path);
    expect((await download()).error).toBeNull();

    const { error } = await service
      .from("user_files")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", fileId);
    expect(error).toBeNull();

    expect((await download()).data).toBeNull();
  });

  it("refuses every storage function and every private file to a deactivated user", async () => {
    const created = await call("storage-create-upload-url", UPLOAD);
    const { fileId, path } = created.data;
    pathsToRemove.push(path);
    await putObject(created.data, CONTENT);
    expect(await confirm(fileId)).toBe("confirmed");
    const readable = async () => ({
      rows: (await owner.from("user_files").select("id").eq("id", fileId)).data?.length,
      object: (await owner.storage.from("files").download(path)).data !== null,
    });
    expect(await readable()).toEqual({ rows: 1, object: true });

    await setProfile(service, ownerId, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

    const refused = { status: 403, code: "forbidden" };
    expect(await call("storage-create-upload-url", UPLOAD)).toEqual(refused);
    expect(await confirm(fileId)).toBe("28000");
    expect(await call("storage-delete-file", { fileId })).toEqual(refused);
    expect(await readable()).toEqual({ rows: 0, object: false });
  });
});
