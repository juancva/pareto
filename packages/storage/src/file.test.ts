/**
 * Unit tests for packages/storage/src/file.ts
 * P2 — storage utility coverage.
 *
 * Mocks only external seams: @pareto/db (supabase client) and
 * browser-image-compression (the npm dependency). Internal _internal/
 * modules run with real implementations; image tests use real magic bytes
 * so validateImageMagicBytes exercises actual byte-inspection logic.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ----------------------------------------------------------------
// Mocks — must be hoisted before any import that pulls the module
// ----------------------------------------------------------------

const mockInvoke = vi.fn();
const mockUploadToSignedUrl = vi.fn();
const mockStorageFrom = vi.fn().mockReturnValue({
  uploadToSignedUrl: mockUploadToSignedUrl,
});

vi.mock("@pareto/db", () => ({
  createClient: () => ({
    functions: { invoke: mockInvoke },
    storage: { from: mockStorageFrom },
  }),
}));

// Mock at the external npm seam; compressImage wraps this internally.
vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

import { makeJpegFile, makePngFile } from "./_internal/test-helpers";

function makeFile(
  name = "document.pdf",
  type = "application/pdf",
  sizeBytes = 1024,
): File {
  const content = new Uint8Array(sizeBytes);
  return new File([content], name, { type });
}

// ----------------------------------------------------------------
// Import after mocks
// ----------------------------------------------------------------

import imageCompression from "browser-image-compression";
import { uploadFile, linkFile, deleteFile } from "./file";

// ----------------------------------------------------------------
// uploadFile
// ----------------------------------------------------------------

describe("uploadFile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStorageFrom.mockReturnValue({ uploadToSignedUrl: mockUploadToSignedUrl });
  });

  it("returns fileId and path on success (PDF)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok123", path: "uid/general/abc.pdf", fileId: "file-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("test.pdf", "application/pdf", 2048);
    const result = await uploadFile(file);

    expect(result).toEqual({ fileId: "file-uuid", path: "uid/general/abc.pdf" });
    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-create-upload-url",
      expect.objectContaining({
        body: expect.objectContaining({ bucket: "files", mimeType: "application/pdf" }),
      }),
    );
    expect(mockUploadToSignedUrl).toHaveBeenCalledWith(
      "uid/general/abc.pdf",
      "tok123",
      file,
      { contentType: "application/pdf" },
    );
  });

  it("rejects unsupported MIME type before any network call", async () => {
    const file = makeFile("virus.exe", "application/x-msdownload", 100);
    await expect(uploadFile(file)).rejects.toThrow("not supported");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("rejects empty file before any network call", async () => {
    const file = makeFile("empty.pdf", "application/pdf", 0);
    Object.defineProperty(file, "size", { value: 0 });
    // file.ts:86-87 short-circuits with "File is empty." BEFORE the size
    // guard runs; the "smaller than" assertion belongs to the oversize case.
    await expect(uploadFile(file)).rejects.toThrow("empty");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("rejects oversized file before any network call", async () => {
    const file = makeFile("big.pdf", "application/pdf", 1024);
    Object.defineProperty(file, "size", { value: 60 * 1024 * 1024 }); // 60 MB
    await expect(uploadFile(file)).rejects.toThrow("smaller than");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("accepts JPEG with valid magic bytes (real validateImageMagicBytes)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: "img-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeJpegFile();
    const result = await uploadFile(file);

    expect(result.fileId).toBe("img-uuid");
  });

  it("accepts PNG with valid magic bytes (real validateImageMagicBytes)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.png", fileId: "png-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makePngFile();
    const result = await uploadFile(file);

    expect(result.fileId).toBe("png-uuid");
  });

  it("skips magic-byte check for non-image MIME types (PDF succeeds without magic bytes)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/general/doc.pdf", fileId: "pdf-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    // Plain Uint8Array, no magic bytes — would fail image validation if checked
    const file = makeFile("doc.pdf", "application/pdf", 512);
    const result = await uploadFile(file);

    expect(result.fileId).toBe("pdf-uuid");
  });

  it("calls browser-image-compression for images when compressIfImage is true (default)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: "img-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeJpegFile("photo.jpg");
    await uploadFile(file, { compressIfImage: true });

    expect(imageCompression).toHaveBeenCalled();
  });

  it("does NOT call browser-image-compression when compressIfImage is false", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: "img-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeJpegFile("photo.jpg");
    await uploadFile(file, { compressIfImage: false });

    expect(imageCompression).not.toHaveBeenCalled();
  });

  it("does NOT call browser-image-compression for non-image files", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/general/doc.pdf", fileId: "f1" }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await uploadFile(file);

    expect(imageCompression).not.toHaveBeenCalled();
  });

  it("throws user-friendly message when EF returns an error envelope", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: null,
        error: { code: "invalid_mime", message: "This file type is not allowed." },
      },
      error: null,
    });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await expect(uploadFile(file)).rejects.toThrow("This file type is not allowed.");
  });

  it("throws user-friendly message when EF invoke itself errors", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: null,
      error: { message: "FunctionsFetchError: Failed to fetch" },
    });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await expect(uploadFile(file)).rejects.toThrow(/Network error/i);
  });

  it("throws user-friendly message when uploadToSignedUrl fails", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/general/doc.pdf", fileId: "f-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({
      error: { message: "Payload too large", status: 413 },
    });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await expect(uploadFile(file)).rejects.toThrow(/too large/i);
  });

  it("respects custom bucket option", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/general/x.pdf", fileId: "f1" }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("x.pdf", "application/pdf", 512);
    await uploadFile(file, { bucket: "temp" });

    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-create-upload-url",
      expect.objectContaining({ body: expect.objectContaining({ bucket: "temp" }) }),
    );
    expect(mockStorageFrom).toHaveBeenCalledWith("temp");
  });

  it("passes entityType to the EF body", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/invoices/x.pdf", fileId: "f2" }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("invoice.pdf", "application/pdf", 512);
    await uploadFile(file, { entityType: "invoices" });

    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-create-upload-url",
      expect.objectContaining({
        body: expect.objectContaining({ entityType: "invoices" }),
      }),
    );
  });

  it("retries uploadToSignedUrl on transient failure and succeeds on second attempt", async () => {
    vi.useFakeTimers();
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/general/retry.pdf", fileId: "retry-uuid" },
        error: null,
      },
      error: null,
    });
    // First attempt: simulated network drop (plain Error, no status -> retryable).
    // Second attempt: success.
    mockUploadToSignedUrl
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({ error: null });

    const file = makeFile("retry.pdf", "application/pdf", 512);
    const promise = uploadFile(file);
    // Advance past the 1s retry delay (UPLOAD_RETRY_DELAYS_MS[0]).
    await vi.advanceTimersByTimeAsync(1100);
    const result = await promise;

    expect(result.fileId).toBe("retry-uuid");
    expect(mockUploadToSignedUrl).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

// ----------------------------------------------------------------
// linkFile
// ----------------------------------------------------------------

describe("linkFile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resolves when EF returns no error", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { confirmed: true }, error: null },
      error: null,
    });

    await expect(
      linkFile("file-uuid", { type: "documents", id: "entity-uuid" }),
    ).resolves.toBeUndefined();

    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-confirm-file",
      expect.objectContaining({
        body: { fileId: "file-uuid", entityType: "documents", entityId: "entity-uuid" },
      }),
    );
  });

  it("throws user-friendly message when EF invoke errors", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: null,
      error: { message: "Failed to fetch" },
    });

    await expect(linkFile("f-id", { type: "documents", id: "e-id" })).rejects.toThrow(
      /Network error/i,
    );
  });

  it("throws when EF returns error envelope", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: null, error: { code: "not_found", message: "File not found." } },
      error: null,
    });

    await expect(linkFile("f-id", { type: "documents", id: "e-id" })).rejects.toThrow(
      "File not found.",
    );
  });
});

// ----------------------------------------------------------------
// deleteFile
// ----------------------------------------------------------------

describe("deleteFile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resolves when EF returns success", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { deleted: true }, error: null },
      error: null,
    });

    await expect(deleteFile("file-uuid")).resolves.toBeUndefined();

    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-delete-file",
      expect.objectContaining({ body: { fileId: "file-uuid" } }),
    );
  });

  it("throws user-friendly message when EF invoke errors", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: null,
      error: { message: "Failed to fetch" },
    });

    await expect(deleteFile("f-id")).rejects.toThrow(/Network error/i);
  });

  it("throws when EF returns error envelope", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: null, error: { code: "not_found", message: "File not found." } },
      error: null,
    });

    await expect(deleteFile("f-id")).rejects.toThrow("File not found.");
  });
});
