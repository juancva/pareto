/**
 * Unit tests for lib/storage/file-actions.ts (Server Actions).
 *
 * P1 — file upload lifecycle backed by RPCs (Wave 2A): create_user_file,
 * confirm_user_file (idempotent), soft_delete_user_file (DB-first delete order).
 *
 * Tests verify:
 *  - input validation guards (bucket, mime, size, entity_type, uuid format)
 *  - RPC happy paths
 *  - confirm_user_file idempotency: was_idempotent=true skips audit log
 *  - confirm_user_file conflict: ERRCODE 40001 -> already_confirmed_different
 *  - deleteFile order: rpc("soft_delete_user_file") FIRST, then storage.remove
 *  - deleteFile orphan-storage: storage failure post-RPC logs critical, still returns success
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockRequireAuth,
  mockRpc,
  mockCreateSignedUploadUrl,
  mockStorageRemove,
  mockLogError,
  mockLogAudit,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockRpc: vi.fn(),
  mockCreateSignedUploadUrl: vi.fn(),
  mockStorageRemove: vi.fn(),
  mockLogError: vi.fn(),
  mockLogAudit: vi.fn().mockResolvedValue(undefined),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAuthAction: mockRequireAuth,
  requireActiveUserAction: vi.fn(),
  requireAdminAction: vi.fn(),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAudit: mockLogAudit,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("server-only", () => ({}));

import { createUploadUrl, confirmFileUpload, deleteFile } from "@/lib/storage/file-actions";

const VALID_USER = { id: "user-abc-123" };
const VALID_BUCKET = "files";
const VALID_MIME = "image/png";
const VALID_SIZE = 1_048_576; // 1 MB
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const FILE_ID = "11111111-2222-3333-4444-555555555555";

function fakeSupabase() {
  return {
    rpc: mockRpc,
    storage: {
      from: vi.fn(() => ({
        createSignedUploadUrl: mockCreateSignedUploadUrl,
        remove: mockStorageRemove,
      })),
    },
  } as unknown as Parameters<typeof mockRequireAuth>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAuth.mockResolvedValue({ user: VALID_USER, supabase: fakeSupabase() });
});

// ─── createUploadUrl ──────────────────────────────────────────────────────────

describe("createUploadUrl", () => {
  beforeEach(() => {
    mockCreateSignedUploadUrl.mockResolvedValue({
      data: { token: "signed-token-abc", path: "user-abc-123/general/uuid.png" },
      error: null,
    });
    mockRpc.mockResolvedValue({ data: { file_id: FILE_ID }, error: null });
  });

  it("returns token, path, and fileId on success", async () => {
    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error).toBeNull();
    expect(result.data?.token).toBe("signed-token-abc");
    expect(result.data?.fileId).toBe(FILE_ID);
    expect(mockRpc).toHaveBeenCalledWith(
      "create_user_file",
      expect.objectContaining({
        p_bucket: VALID_BUCKET,
        p_file_name: expect.any(String),
        p_file_size: VALID_SIZE,
        p_mime_type: VALID_MIME,
      }),
    );
  });

  it("returns auth_required error when user is not authenticated", async () => {
    mockRequireAuth.mockResolvedValue({
      data: null,
      error: { code: "auth_required", message: "Sign in" },
    });

    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("auth_required");
  });

  it("returns invalid_bucket error for disallowed bucket names", async () => {
    const result = await createUploadUrl("secret-bucket", "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("invalid_bucket");
    expect(mockRequireAuth).not.toHaveBeenCalled();
  });

  it("returns invalid_mime error for disallowed MIME types", async () => {
    const result = await createUploadUrl(
      VALID_BUCKET,
      "script.exe",
      "application/x-msdownload",
      VALID_SIZE,
    );

    expect(result.error?.code).toBe("invalid_mime");
  });

  it("returns invalid_size error when fileSize is 0", async () => {
    const result = await createUploadUrl(VALID_BUCKET, "empty.png", VALID_MIME, 0);
    expect(result.error?.code).toBe("invalid_size");
  });

  it("returns invalid_size error when fileSize exceeds 50 MB limit", async () => {
    const result = await createUploadUrl(VALID_BUCKET, "huge.png", VALID_MIME, 60_000_000);
    expect(result.error?.code).toBe("invalid_size");
  });

  it("returns invalid_entity_type error for disallowed entityType", async () => {
    const result = await createUploadUrl(
      VALID_BUCKET,
      "doc.pdf",
      "application/pdf",
      VALID_SIZE,
      "../traversal",
    );

    expect(result.error?.code).toBe("invalid_entity_type");
  });

  it("returns signed_url_failed error and calls logError when Supabase storage fails", async () => {
    mockCreateSignedUploadUrl.mockResolvedValue({
      data: null,
      error: { message: "bucket not found" },
    });

    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("signed_url_failed");
    expect(mockLogError).toHaveBeenCalledWith(
      "storage.create_upload_url",
      expect.any(String),
      expect.any(Object),
    );
  });

  it("returns unexpected error when create_user_file RPC fails", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "DB error", code: "XX000" } });

    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalled();
  });
});

// ─── confirmFileUpload ────────────────────────────────────────────────────────

describe("confirmFileUpload", () => {
  it("returns confirmed:true and logs audit on first confirmation", async () => {
    mockRpc.mockResolvedValue({
      data: { confirmed: true, was_idempotent: false },
      error: null,
    });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error).toBeNull();
    expect(result.data?.confirmed).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("confirm_user_file", {
      p_file_id: FILE_ID,
      p_entity_type: "documents",
      p_entity_id: VALID_UUID,
    });
    expect(mockLogAudit).toHaveBeenCalledTimes(1);
  });

  it("re-confirming same entity returns success without duplicate audit log", async () => {
    mockRpc.mockResolvedValue({
      data: { confirmed: true, was_idempotent: true },
      error: null,
    });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error).toBeNull();
    expect(result.data?.confirmed).toBe(true);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("returns already_confirmed_different on ERRCODE 40001 conflict", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "40001", message: "already confirmed" },
    });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error?.code).toBe("already_confirmed_different");
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("returns not_found on ERRCODE P0002", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "P0002", message: "not found" },
    });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error?.code).toBe("not_found");
  });

  it("returns auth_required when user is not authenticated", async () => {
    mockRequireAuth.mockResolvedValue({
      data: null,
      error: { code: "auth_required", message: "Sign in" },
    });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error?.code).toBe("auth_required");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns invalid_entity_type for disallowed entity types", async () => {
    const result = await confirmFileUpload(FILE_ID, "../../etc", VALID_UUID);

    expect(result.error?.code).toBe("invalid_entity_type");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns invalid_entity_id for malformed UUID", async () => {
    const result = await confirmFileUpload(FILE_ID, "documents", "not-a-uuid");

    expect(result.error?.code).toBe("invalid_entity_id");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns not_found for malformed file_id (defense-in-depth)", async () => {
    const result = await confirmFileUpload("bad-id", "documents", VALID_UUID);

    expect(result.error?.code).toBe("not_found");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

// ─── deleteFile ───────────────────────────────────────────────────────────────

describe("deleteFile", () => {
  beforeEach(() => {
    mockRpc.mockResolvedValue({
      data: { deleted: true, bucket: "files", storage_path: "user-abc-123/general/uuid.png" },
      error: null,
    });
    mockStorageRemove.mockResolvedValue({ error: null });
  });

  it("returns deleted:true on success and logs audit", async () => {
    const result = await deleteFile(FILE_ID);

    expect(result.error).toBeNull();
    expect(result.data?.deleted).toBe(true);
    expect(mockLogAudit).toHaveBeenCalledTimes(1);
  });

  it("calls soft_delete_user_file RPC FIRST, then storage.remove (C2 fix)", async () => {
    const callOrder: string[] = [];
    mockRpc.mockImplementation(() => {
      callOrder.push("rpc");
      return Promise.resolve({
        data: { deleted: true, bucket: "files", storage_path: "user/path.png" },
        error: null,
      });
    });
    mockStorageRemove.mockImplementation(() => {
      callOrder.push("storage");
      return Promise.resolve({ error: null });
    });

    await deleteFile(FILE_ID);

    expect(callOrder).toEqual(["rpc", "storage"]);
  });

  it("does NOT call storage.remove when RPC fails (no orphan reasoning needed)", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "P0002", message: "not found" },
    });

    const result = await deleteFile(FILE_ID);

    expect(result.error?.code).toBe("not_found");
    expect(mockStorageRemove).not.toHaveBeenCalled();
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("returns deleted:true and logs critical when storage cleanup fails post-RPC (orphan_storage)", async () => {
    mockStorageRemove.mockResolvedValue({ error: { message: "bucket missing" } });

    const result = await deleteFile(FILE_ID);

    expect(result.error).toBeNull();
    expect(result.data?.deleted).toBe(true);
    expect(mockLogError).toHaveBeenCalledWith(
      "storage.delete_file.orphan_storage",
      "bucket missing",
      expect.objectContaining({ severity: "critical" }),
    );
    expect(mockLogAudit).toHaveBeenCalledTimes(1);
  });

  it("returns auth_required when user is not authenticated", async () => {
    mockRequireAuth.mockResolvedValue({
      data: null,
      error: { code: "auth_required", message: "Sign in" },
    });

    const result = await deleteFile(FILE_ID);

    expect(result.error?.code).toBe("auth_required");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockStorageRemove).not.toHaveBeenCalled();
  });

  it("returns not_found for malformed file_id (defense-in-depth)", async () => {
    const result = await deleteFile("bad-id");

    expect(result.error?.code).toBe("not_found");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
