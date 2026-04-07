/**
 * Unit tests for lib/storage/file-actions.ts (Server Actions)
 * P1 — file upload lifecycle: auth validation, MIME/size guards, signed URL creation,
 * file row tracking, confirmation, and deletion order (storage before DB).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mocks ──────────────────────────────────────────────────────────

const {
  mockGetUser,
  mockFrom,
  mockCreateSignedUploadUrl,
  mockStorageRemove,
  mockInsert,
  mockSelect,
  mockSingle,
  mockEq,
  mockUpdate,
  mockLogError,
  mockLogAudit,
} = vi.hoisted(() => {
  const mockSingle = vi.fn();
  const mockEq = vi.fn();
  const mockSelect = vi.fn(() => ({ single: mockSingle, eq: mockEq }));
  const mockInsert = vi.fn(() => ({ select: mockSelect }));
  const mockUpdate = vi.fn(() => ({ eq: mockEq }));
  const mockCreateSignedUploadUrl = vi.fn();
  const mockStorageRemove = vi.fn();

  return {
    mockGetUser: vi.fn(),
    mockFrom: vi.fn(),
    mockCreateSignedUploadUrl,
    mockStorageRemove,
    mockInsert,
    mockSelect,
    mockSingle,
    mockEq,
    mockUpdate,
    mockLogError: vi.fn(),
    mockLogAudit: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    storage: {
      from: vi.fn(() => ({
        createSignedUploadUrl: mockCreateSignedUploadUrl,
        remove: mockStorageRemove,
      })),
    },
  })),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAudit: mockLogAudit,
}));

// server-only module must be mocked to prevent import errors in test env
vi.mock("server-only", () => ({}));

import { createUploadUrl, confirmFileUpload, deleteFile } from "@/lib/storage/file-actions";

const VALID_USER = { id: "user-abc-123" };
const VALID_BUCKET = "files";
const VALID_MIME = "image/png";
const VALID_SIZE = 1_048_576; // 1 MB
const FILE_ID = "file-row-uuid";

// ─── createUploadUrl ──────────────────────────────────────────────────────────

describe("createUploadUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: VALID_USER }, error: null });
    mockCreateSignedUploadUrl.mockResolvedValue({
      data: { token: "signed-token-abc", path: "user-abc-123/general/uuid.png" },
      error: null,
    });
    // Chain: .from().insert().select().single()
    mockSingle.mockResolvedValue({ data: { id: FILE_ID }, error: null });
    mockEq.mockReturnThis();
    mockSelect.mockReturnValue({ single: mockSingle, eq: mockEq });
    mockInsert.mockReturnValue({ select: mockSelect });
    mockFrom.mockReturnValue({ insert: mockInsert, select: mockSelect, update: mockUpdate });
  });

  it("returns token, path, and fileId on success", async () => {
    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error).toBeNull();
    expect(result.data?.token).toBe("signed-token-abc");
    expect(result.data?.fileId).toBe(FILE_ID);
  });

  it("returns auth_required error when user is not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("auth_required");
  });

  it("returns invalid_bucket error for disallowed bucket names", async () => {
    const result = await createUploadUrl("secret-bucket", "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("invalid_bucket");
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

  it("returns tracking_failed error and calls logError when DB insert fails", async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: "insert failed" } });

    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("tracking_failed");
    expect(mockLogError).toHaveBeenCalled();
  });

  it("returns unexpected error and calls logError when an exception is thrown", async () => {
    mockGetUser.mockRejectedValue(new Error("Network failure"));

    const result = await createUploadUrl(VALID_BUCKET, "report.png", VALID_MIME, VALID_SIZE);

    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledWith(
      "storage.create_upload_url.unexpected",
      "Network failure",
    );
  });
});

// ─── confirmFileUpload ────────────────────────────────────────────────────────

describe("confirmFileUpload", () => {
  const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: VALID_USER }, error: null });

    // Chain for .from().select().eq().single() (fetch file record)
    const mockFetchSingle = vi.fn().mockResolvedValue({
      data: { id: FILE_ID, user_id: VALID_USER.id, is_confirmed: false },
      error: null,
    });
    const mockFetchEq = vi.fn().mockReturnValue({ single: mockFetchSingle });
    const mockFetchSelect = vi.fn().mockReturnValue({ eq: mockFetchEq });

    // Chain for .from().update().eq() (confirm update)
    const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
    const mockUpdateFn = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_files") {
        return {
          select: mockFetchSelect,
          update: mockUpdateFn,
        };
      }
      return { select: mockFetchSelect, update: mockUpdateFn };
    });
  });

  it("returns { confirmed: true } on success", async () => {
    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error).toBeNull();
    expect(result.data?.confirmed).toBe(true);
  });

  it("returns auth_required when user is not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error?.code).toBe("auth_required");
  });

  it("returns not_found when file record does not exist", async () => {
    const mockFetchSingle = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: "not found" } });
    const mockFetchEq = vi.fn().mockReturnValue({ single: mockFetchSingle });
    const mockFetchSelect = vi.fn().mockReturnValue({ eq: mockFetchEq });
    mockFrom.mockReturnValue({ select: mockFetchSelect });

    const result = await confirmFileUpload(FILE_ID, "documents", VALID_UUID);

    expect(result.error?.code).toBe("not_found");
  });

  it("returns invalid_entity_type for disallowed entity types", async () => {
    const result = await confirmFileUpload(FILE_ID, "../../etc", VALID_UUID);

    expect(result.error?.code).toBe("invalid_entity_type");
  });

  it("returns invalid_entity_id for malformed UUID", async () => {
    const result = await confirmFileUpload(FILE_ID, "documents", "not-a-uuid");

    expect(result.error?.code).toBe("invalid_entity_id");
  });
});

// ─── deleteFile ───────────────────────────────────────────────────────────────

describe("deleteFile", () => {
  const FILE_RECORD = {
    id: FILE_ID,
    user_id: VALID_USER.id,
    bucket: "files",
    storage_path: "user-abc-123/general/uuid.png",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: VALID_USER }, error: null });
    mockStorageRemove.mockResolvedValue({ error: null });

    const mockFetchSingle = vi.fn().mockResolvedValue({ data: FILE_RECORD, error: null });
    const mockFetchEq = vi.fn().mockReturnValue({ single: mockFetchSingle });
    const mockFetchSelect = vi.fn().mockReturnValue({ eq: mockFetchEq });
    const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
    const mockUpdateFn = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockFrom.mockReturnValue({ select: mockFetchSelect, update: mockUpdateFn });
  });

  it("returns { deleted: true } on success", async () => {
    const result = await deleteFile(FILE_ID);

    expect(result.error).toBeNull();
    expect(result.data?.deleted).toBe(true);
  });

  it("deletes from Storage API before deleting the DB row", async () => {
    const callOrder: string[] = [];
    mockStorageRemove.mockImplementation(() => {
      callOrder.push("storage");
      return Promise.resolve({ error: null });
    });

    const mockUpdateEq = vi.fn().mockImplementation(() => {
      callOrder.push("db");
      return Promise.resolve({ error: null });
    });
    const mockUpdateFn = vi.fn().mockReturnValue({ eq: mockUpdateEq });
    const mockFetchSingle = vi.fn().mockResolvedValue({ data: FILE_RECORD, error: null });
    const mockFetchEq = vi.fn().mockReturnValue({ single: mockFetchSingle });
    const mockFetchSelect = vi.fn().mockReturnValue({ eq: mockFetchEq });
    mockFrom.mockReturnValue({ select: mockFetchSelect, update: mockUpdateFn });

    await deleteFile(FILE_ID);

    expect(callOrder[0]).toBe("storage");
    expect(callOrder[1]).toBe("db");
  });

  it("returns auth_required when user is not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const result = await deleteFile(FILE_ID);

    expect(result.error?.code).toBe("auth_required");
  });

  it("returns not_found when file record does not exist", async () => {
    const mockFetchSingle = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: "not found" } });
    const mockFetchEq = vi.fn().mockReturnValue({ single: mockFetchSingle });
    const mockFetchSelect = vi.fn().mockReturnValue({ eq: mockFetchEq });
    mockFrom.mockReturnValue({ select: mockFetchSelect });

    const result = await deleteFile(FILE_ID);

    expect(result.error?.code).toBe("not_found");
  });

  it("returns storage_delete_failed and calls logError when Storage API fails", async () => {
    mockStorageRemove.mockResolvedValue({ error: { message: "bucket missing" } });

    const result = await deleteFile(FILE_ID);

    expect(result.error?.code).toBe("storage_delete_failed");
    expect(mockLogError).toHaveBeenCalledWith(
      "storage.delete_storage_object",
      "bucket missing",
      expect.any(Object),
    );
  });

  it("returns { deleted: true, rowCleanupPending: true } when storage succeeds but DB row update fails", async () => {
    const mockUpdateEq = vi.fn().mockResolvedValue({ error: { message: "DB error" } });
    const mockUpdateFn = vi.fn().mockReturnValue({ eq: mockUpdateEq });
    const mockFetchSingle = vi.fn().mockResolvedValue({ data: FILE_RECORD, error: null });
    const mockFetchEq = vi.fn().mockReturnValue({ single: mockFetchSingle });
    const mockFetchSelect = vi.fn().mockReturnValue({ eq: mockFetchEq });
    mockFrom.mockReturnValue({ select: mockFetchSelect, update: mockUpdateFn });

    const result = await deleteFile(FILE_ID);

    expect(result.error).toBeNull();
    expect(result.data?.deleted).toBe(true);
    expect(result.data?.rowCleanupPending).toBe(true);
  });
});
