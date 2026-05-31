/**
 * Integration test for the storage Edge Function chain.
 *
 * Validates the HTTP path through:
 *   uploadFile adapter → storage-create-upload-url EF → create_user_file RPC (allowlist)
 *   linkFile adapter   → storage-confirm-file EF      → confirm_user_file RPC (allowlist)
 *   deleteFile adapter → storage-delete-file EF       → soft_delete_user_file RPC
 *
 * SKIPPED BY DEFAULT. Requires a real Supabase project (local or remote) with:
 *   - Edge Functions deployed (`supabase functions deploy` or `supabase start` from
 *     the project root where supabase/functions/ contains the storage-* dirs)
 *   - Migration `20260517163827_storage_entity_type_allowlist_in_rpc.sql` applied
 *   - A test user with credentials (admin@example.com / Password123! by default for local)
 *
 * Gate via env var to keep `pnpm test` clean:
 *   SUPABASE_INTEGRATION=1 pnpm --filter @pareto/storage test edge-functions.integration
 *
 * Env vars (all optional, with local defaults):
 *   SUPABASE_URL              http://127.0.0.1:54321
 *   SUPABASE_PUBLISHABLE_KEY  sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH (local default)
 *   TEST_USER_EMAIL           admin@example.com
 *   TEST_USER_PASSWORD        Password123!
 *
 * For staging/preview: override all 4 env vars before running.
 *
 * Tracked in App Health: this test exists but is NOT wired to CI yet (follow-up).
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";

const RUN = process.env.SUPABASE_INTEGRATION === "1";

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const TEST_EMAIL = process.env.TEST_USER_EMAIL ?? "admin@example.com";
const TEST_PASSWORD = process.env.TEST_USER_PASSWORD ?? "Password123!";

const ALLOWED_ENTITY = "documents";
const INVALID_ENTITY = "bogus_invalid_xyz_not_in_allowlist";
const TEST_ENTITY_ID = "00000000-0000-0000-0000-000000000099";

async function getJwt(): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(`Auth failed: HTTP ${res.status} ${await res.text()}`);
  }
  const json = (await res.json()) as { access_token: string };
  return json.access_token;
}

async function callEf<T = unknown>(
  jwt: string,
  fn: string,
  payload: Record<string, unknown>,
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
      apikey: PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const body = (await res.json()) as T;
  return { status: res.status, body };
}

interface UploadUrlResponse {
  data?: { token: string; path: string; fileId: string };
  error?: { code: string; message: string };
}

interface ConfirmResponse {
  // EF intentionally exposes only { confirmed }; the RPC's was_idempotent flag is
  // not surfaced to the caller (caller does not need to distinguish first-confirm
  // from re-confirm at the boundary).
  data?: { confirmed: boolean };
  error?: { code: string; message: string };
}

interface DeleteResponse {
  // EF performs storage object cleanup internally; the caller does not receive
  // bucket/path because no caller needs them for follow-up work.
  data?: { deleted: boolean };
  error?: { code: string; message: string };
}

describe.skipIf(!RUN)("storage Edge Functions (integration)", () => {
  let jwt: string;
  const createdFileIds: string[] = [];

  beforeAll(async () => {
    jwt = await getJwt();
  });

  afterAll(async () => {
    // Best-effort cleanup. Soft-delete every file created in this run so we don't
    // leave orphan user_files rows behind. Storage object cleanup is the RPC's job.
    for (const fileId of createdFileIds) {
      await callEf(jwt, "storage-delete-file", { fileId }).catch(() => {});
    }
  });

  describe("storage-create-upload-url", () => {
    it("returns 200 with signed URL for a valid entityType (documents)", async () => {
      const { status, body } = await callEf<UploadUrlResponse>(jwt, "storage-create-upload-url", {
        bucket: "files",
        fileName: "test.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
        entityType: ALLOWED_ENTITY,
      });

      expect(status).toBe(200);
      expect(body.error).toBeFalsy();
      expect(body.data?.token).toBeTruthy();
      // Storage path follows {user_id}/{entity_type}/{uuid}.{ext}
      expect(body.data?.path).toMatch(/\.pdf$/);
      expect(body.data?.fileId).toMatch(/^[0-9a-f-]{36}$/);

      if (body.data?.fileId) createdFileIds.push(body.data.fileId);
    });

    it("returns 200 when entityType is omitted (null is allowed for unlinked uploads)", async () => {
      const { status, body } = await callEf<UploadUrlResponse>(jwt, "storage-create-upload-url", {
        bucket: "files",
        fileName: "unlinked.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
      });

      expect(status).toBe(200);
      expect(body.error).toBeFalsy();
      expect(body.data?.fileId).toBeTruthy();

      if (body.data?.fileId) createdFileIds.push(body.data.fileId);
    });

    it("returns 4xx with Invalid entity_type for a value outside the allowlist", async () => {
      const { status, body } = await callEf<UploadUrlResponse>(jwt, "storage-create-upload-url", {
        bucket: "files",
        fileName: "rejected.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
        entityType: INVALID_ENTITY,
      });

      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(500);
      expect(body.data).toBeFalsy();
      expect(JSON.stringify(body.error ?? body)).toMatch(/invalid.*entity_type/i);
    });
  });

  describe("storage-confirm-file", () => {
    let fileId: string;

    beforeAll(async () => {
      const { body } = await callEf<UploadUrlResponse>(jwt, "storage-create-upload-url", {
        bucket: "files",
        fileName: "confirm-test.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
        entityType: ALLOWED_ENTITY,
      });
      if (!body.data?.fileId) throw new Error("Setup: create_user_file failed");
      fileId = body.data.fileId;
      createdFileIds.push(fileId);
    });

    it("confirms the file on first call", async () => {
      const { status, body } = await callEf<ConfirmResponse>(jwt, "storage-confirm-file", {
        fileId,
        entityType: ALLOWED_ENTITY,
        entityId: TEST_ENTITY_ID,
      });

      expect(status).toBe(200);
      expect(body.error).toBeFalsy();
      expect(body.data?.confirmed).toBe(true);
    });

    it("is idempotent: re-confirming the same entity returns 200 without error", async () => {
      const { status, body } = await callEf<ConfirmResponse>(jwt, "storage-confirm-file", {
        fileId,
        entityType: ALLOWED_ENTITY,
        entityId: TEST_ENTITY_ID,
      });

      expect(status).toBe(200);
      expect(body.error).toBeFalsy();
      expect(body.data?.confirmed).toBe(true);
    });

    it("rejects an invalid entityType with the allowlist error (defense in depth)", async () => {
      // Use a fresh file because the existing one is already confirmed.
      const { body: created } = await callEf<UploadUrlResponse>(jwt, "storage-create-upload-url", {
        bucket: "files",
        fileName: "reject-confirm.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
      });
      const freshId = created.data?.fileId;
      if (!freshId) throw new Error("Setup: failed to create file for invalid-entityType test");
      createdFileIds.push(freshId);

      const { status, body } = await callEf<ConfirmResponse>(jwt, "storage-confirm-file", {
        fileId: freshId,
        entityType: INVALID_ENTITY,
        entityId: TEST_ENTITY_ID,
      });

      expect(status).toBeGreaterThanOrEqual(400);
      expect(JSON.stringify(body.error ?? body)).toMatch(/invalid.*entity_type/i);
    });
  });

  describe("storage-delete-file", () => {
    it("soft-deletes the file (storage cleanup handled internally by the EF)", async () => {
      const { body: created } = await callEf<UploadUrlResponse>(jwt, "storage-create-upload-url", {
        bucket: "files",
        fileName: "delete-test.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
      });
      const fileId = created.data?.fileId;
      if (!fileId) throw new Error("Setup: failed to create file for delete test");

      const { status, body } = await callEf<DeleteResponse>(jwt, "storage-delete-file", {
        fileId,
      });

      expect(status).toBe(200);
      expect(body.error).toBeFalsy();
      expect(body.data?.deleted).toBe(true);
    });
  });
});
