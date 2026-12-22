import { describe, it, expect, vi, beforeEach } from "vitest";

const mockInvoke = vi.fn();
const mockUploadToSignedUrl = vi.fn();
const mockStorageFrom = vi.fn().mockReturnValue({
  uploadToSignedUrl: mockUploadToSignedUrl,
});

vi.mock("@repo/db", () => ({
  createClient: () => ({
    functions: { invoke: mockInvoke },
    storage: { from: mockStorageFrom },
  }),
}));

vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

import { makeJpegFile, makePngFile } from "./_internal/test-helpers";

function httpError(context: Response): Error {
  const error = new Error("Edge Function returned a non-2xx status code");
  return Object.assign(error, { name: "FunctionsHttpError", context });
}

function refusal(code: string, status: number) {
  const envelope = { data: null, error: { code, message: "Text of the function" } };
  return { data: null, error: httpError(new Response(JSON.stringify(envelope), { status })) };
}

function makeFile(name = "document.pdf", type = "application/pdf", sizeBytes = 1024): File {
  const content = new Uint8Array(sizeBytes);
  return new File([content], name, { type });
}

import imageCompression from "browser-image-compression";
import { uploadFile, linkFile, deleteFile } from "./file";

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
    expect(mockUploadToSignedUrl).toHaveBeenCalledWith("uid/general/abc.pdf", "tok123", file, {
      contentType: "application/pdf",
    });
  });

  it("rejects unsupported MIME type before any network call", async () => {
    const file = makeFile("virus.exe", "application/x-msdownload", 100);
    await expect(uploadFile(file)).rejects.toThrow("not supported");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("rejects empty file before any network call", async () => {
    const file = makeFile("empty.pdf", "application/pdf", 0);
    Object.defineProperty(file, "size", { value: 0 });
    await expect(uploadFile(file)).rejects.toThrow("empty");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("rejects oversized file before any network call", async () => {
    const file = makeFile("big.pdf", "application/pdf", 1024);
    Object.defineProperty(file, "size", { value: 60 * 1024 * 1024 });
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

  it.each([
    ["invalid_mime", 400, "file_type_unsupported"],
    ["rate_limit_exceeded", 429, "rate_limited"],
  ])("explains the %s that the function answers with status %i", async (code, status, expected) => {
    mockInvoke.mockResolvedValueOnce(refusal(code, status));

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await expect(uploadFile(file)).rejects.toMatchObject({ code: expected });
  });

  it("falls back to the general text when the failure has no envelope to read", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: null,
      error: httpError(new Response("<html>Bad gateway</html>", { status: 502 })),
    });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    await expect(uploadFile(file)).rejects.toMatchObject({ code: "unexpected" });
  });

  it("throws user-friendly message when EF invoke itself errors", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: null,
      error: { name: "FunctionsFetchError", message: "Failed to send a request" },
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
      error: { message: "The object exceeded the maximum size", statusCode: "413" },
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

  describe("when the upload answers with a failure", () => {
    const answer = (statusCode: string) => ({
      error: Object.assign(new Error("raw"), { status: 400, statusCode }),
    });

    async function uploadThrough(...answers: unknown[]) {
      vi.useFakeTimers();
      mockInvoke.mockResolvedValueOnce({
        data: { data: { token: "tok", path: "uid/general/a.pdf", fileId: "f-uuid" }, error: null },
        error: null,
      });
      for (const each of answers) mockUploadToSignedUrl.mockResolvedValueOnce(each);
      const outcome = uploadFile(makeFile()).catch((error: unknown) => error);
      await vi.runAllTimersAsync();
      vi.useRealTimers();
      return outcome;
    }

    it("tries again when the storage service was down", async () => {
      expect(await uploadThrough(answer("503"), { error: null })).toMatchObject({
        fileId: "f-uuid",
      });
      expect(mockUploadToSignedUrl).toHaveBeenCalledTimes(2);
    });

    it("accepts that an earlier attempt already stored the file", async () => {
      expect(await uploadThrough(answer("503"), answer("409"))).toMatchObject({
        fileId: "f-uuid",
      });
    });

    it("does not repeat a request that the storage refused", async () => {
      expect(await uploadThrough(answer("403"))).toMatchObject({ code: "forbidden" });
      expect(mockUploadToSignedUrl).toHaveBeenCalledOnce();
    });

    it("gives up after the last attempt", async () => {
      const down = answer("503");
      expect(await uploadThrough(down, down, down)).toMatchObject({ cause: down.error });
      expect(mockUploadToSignedUrl).toHaveBeenCalledTimes(3);
    });
  });
});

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
      error: { name: "FunctionsFetchError", message: "Failed to send a request" },
    });

    await expect(linkFile("f-id", { type: "documents", id: "e-id" })).rejects.toThrow(
      /Network error/i,
    );
  });

  it("throws when EF returns error envelope", async () => {
    mockInvoke.mockResolvedValueOnce(refusal("not_found", 404));

    await expect(linkFile("f-id", { type: "documents", id: "e-id" })).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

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
      error: { name: "FunctionsFetchError", message: "Failed to send a request" },
    });

    await expect(deleteFile("f-id")).rejects.toThrow(/Network error/i);
  });

  it("throws when EF returns error envelope", async () => {
    mockInvoke.mockResolvedValueOnce(refusal("not_found", 404));

    await expect(deleteFile("f-id")).rejects.toMatchObject({ code: "not_found" });
  });
});
