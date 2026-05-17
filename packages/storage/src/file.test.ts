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

/**
 * Attaches a custom arrayBuffer() to a File so magic-byte validation
 * reads the supplied bytes instead of the browser Blob implementation.
 * Mirrors the helper in avatar.test.ts.
 */
function withArrayBuffer(file: File, bytes: Uint8Array): File {
  const proxy = file as File & { slice: File["slice"] };
  const originalSlice = proxy.slice.bind(proxy);
  proxy.slice = ((start?: number, end?: number, contentType?: string) => {
    const blob = originalSlice(start, end, contentType);
    const slicedBytes = bytes.slice(start ?? 0, end ?? bytes.length);
    Object.defineProperty(blob, "arrayBuffer", {
      value: () =>
        Promise.resolve(
          slicedBytes.buffer.slice(
            slicedBytes.byteOffset,
            slicedBytes.byteOffset + slicedBytes.byteLength,
          ),
        ),
    });
    return blob;
  }) as File["slice"];
  return proxy;
}

function makeJpegFile(name = "photo.jpg"): File {
  const header = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], name, { type: "image/jpeg" }), header);
}

function makePngFile(name = "photo.png"): File {
  const header = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], name, { type: "image/png" }), header);
}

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
    await expect(uploadFile(file)).rejects.toThrow("smaller than");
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
