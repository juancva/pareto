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

vi.mock("./_internal/validate-image", () => ({
  validateImageMagicBytes: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./_internal/compress-image", () => ({
  compressImage: vi.fn().mockImplementation((file: File) => Promise.resolve(file)),
}));

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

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

import { uploadFile, linkFile, deleteFile } from "./file";
import * as validateImageModule from "./_internal/validate-image";
import * as compressImageModule from "./_internal/compress-image";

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

  it("runs validateImageMagicBytes for image MIME types", async () => {
    const validateSpy = vi.spyOn(validateImageModule, "validateImageMagicBytes");
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: "img-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("photo.jpg", "image/jpeg", 512);
    await uploadFile(file);

    expect(validateSpy).toHaveBeenCalledWith(file);
  });

  it("does NOT run validateImageMagicBytes for non-image MIME types", async () => {
    const validateSpy = vi.spyOn(validateImageModule, "validateImageMagicBytes");
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/general/doc.pdf", fileId: "pdf-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await uploadFile(file);

    expect(validateSpy).not.toHaveBeenCalled();
  });

  it("compresses images when compressIfImage is true (default)", async () => {
    const compressSpy = vi.spyOn(compressImageModule, "compressImage");
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.png", fileId: "png-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("photo.png", "image/png", 1024);
    await uploadFile(file, { compressIfImage: true });

    expect(compressSpy).toHaveBeenCalledWith(file);
  });

  it("skips compression when compressIfImage is false", async () => {
    const compressSpy = vi.spyOn(compressImageModule, "compressImage");
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.png", fileId: "png-uuid" },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("photo.png", "image/png", 1024);
    await uploadFile(file, { compressIfImage: false });

    expect(compressSpy).not.toHaveBeenCalled();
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
    // The storage SDK returns "Payload too large" for 413 responses.
    // toUploadUserMessage matches that substring to "file is too large".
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
