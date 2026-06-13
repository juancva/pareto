/**
 * Unit tests for packages/storage/src/avatar.ts
 * P2 — storage utility coverage.
 * Ported from apps/web/tests/unit/storage/avatars.test.ts.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockUpload, mockGetPublicUrl, mockGetSession, mockRpc } = vi.hoisted(() => ({
  mockUpload: vi.fn().mockResolvedValue({ error: null }),
  mockGetPublicUrl: vi.fn(() => ({ data: { publicUrl: "" } })),
  mockGetSession: vi.fn().mockResolvedValue({
    data: { session: { access_token: "test-token" } },
  }),
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    auth: { getSession: mockGetSession },
    rpc: mockRpc,
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      })),
    },
  })),
}));

vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

import { uploadAvatar, getPublicAvatarUrl } from "./avatar";
import { makeJpegFile, makePngFile, withArrayBuffer } from "./_internal/test-helpers";

describe("uploadAvatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "test-token" } },
    });
  });

  it("calls storage.upload with the correct path and upsert option", async () => {
    await uploadAvatar(makeJpegFile(), "user-123");

    expect(mockUpload).toHaveBeenCalledWith(
      "user-123/avatar.webp",
      expect.any(File),
      expect.objectContaining({ upsert: true, contentType: "image/webp" }),
    );
  });

  it("sets cacheControl to '60' (L2 lesson: avoid stale avatar after upsert)", async () => {
    await uploadAvatar(makeJpegFile(), "user-123");

    expect(mockUpload).toHaveBeenCalledWith(
      "user-123/avatar.webp",
      expect.any(File),
      expect.objectContaining({ cacheControl: "60" }),
    );
  });

  it("returns the storage path after a successful upload", async () => {
    const path = await uploadAvatar(makeJpegFile(), "user-123");
    expect(path).toBe("user-123/avatar.webp");
  });

  it("throws a user-friendly message when storage returns an error", async () => {
    const storageError = new Error("Bucket not found");
    mockUpload.mockResolvedValue({ error: storageError });

    await expect(uploadAvatar(makeJpegFile(), "user-123")).rejects.toThrow("unavailable");
  });

  it("throws when file has invalid magic bytes", async () => {
    const fakeBytes = new TextEncoder().encode("not an image");
    const fakeFile = withArrayBuffer(
      new File([fakeBytes], "fake.jpg", { type: "image/jpeg" }),
      new Uint8Array(fakeBytes),
    );

    await expect(uploadAvatar(fakeFile, "user-123")).rejects.toThrow("File is not a valid image");
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("accepts a PNG file with valid magic bytes", async () => {
    await uploadAvatar(makePngFile(), "user-456");

    expect(mockUpload).toHaveBeenCalledWith(
      "user-456/avatar.webp",
      expect.any(File),
      expect.objectContaining({ upsert: true }),
    );
  });

  it("retries upload on transient failure and succeeds on second attempt", async () => {
    vi.useFakeTimers();
    mockUpload
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({ error: null });

    const promise = uploadAvatar(makeJpegFile(), "user-retry");
    // Advance past the 1s first-retry delay (UPLOAD_RETRY_DELAYS_MS[0]).
    await vi.advanceTimersByTimeAsync(1100);
    await promise;

    expect(mockUpload).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  // Integration logging (log_storage_integration RPC, fire-and-forget).
  // Storage uploads bypass the server, so this RPC is the only seam where
  // integration_logs can record them. See _internal/log-storage-operation.ts.
  it("logs a success outcome via log_storage_integration after upload", async () => {
    await uploadAvatar(makeJpegFile(), "user-123");

    expect(mockRpc).toHaveBeenCalledWith(
      "log_storage_integration",
      expect.objectContaining({
        p_operation: "avatar_upload",
        p_success: true,
        p_duration_ms: expect.any(Number),
      }),
    );
  });

  it("logs a failure outcome with statusCode when storage returns an error", async () => {
    mockUpload.mockResolvedValue({ error: { message: "Payload too large", statusCode: "413" } });

    await expect(uploadAvatar(makeJpegFile(), "user-123")).rejects.toThrow();

    expect(mockRpc).toHaveBeenCalledWith(
      "log_storage_integration",
      expect.objectContaining({
        p_operation: "avatar_upload",
        p_success: false,
        p_status_code: 413,
      }),
    );
  });

  it("does not log when validation fails before the storage call", async () => {
    const fakeBytes = new TextEncoder().encode("not an image");
    const fakeFile = withArrayBuffer(
      new File([fakeBytes], "fake.jpg", { type: "image/jpeg" }),
      new Uint8Array(fakeBytes),
    );

    await expect(uploadAvatar(fakeFile, "user-123")).rejects.toThrow();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("upload still succeeds when the logging RPC rejects (outhouse principle)", async () => {
    mockRpc.mockRejectedValue(new Error("rpc down"));

    const path = await uploadAvatar(makeJpegFile(), "user-123");
    expect(path).toBe("user-123/avatar.webp");
  });
});

describe("getPublicAvatarUrl", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the public URL from storage.getPublicUrl", () => {
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
    });

    const url = getPublicAvatarUrl("user-123/avatar.webp");

    expect(url).toBe("https://cdn.example.com/avatars/user-123/avatar.webp");
    expect(mockGetPublicUrl).toHaveBeenCalledWith("user-123/avatar.webp");
  });
});

