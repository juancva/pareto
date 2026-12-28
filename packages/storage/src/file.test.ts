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
import { uploadFile as uploadFileWith, deleteFile, type UploadFileOptions } from "./file";

const UUID = "abcdef12-3333-4333-8333-333333333333";
const FILE_ID = `file_${UUID}`;
const ENTITY = { type: "documents", id: "33333333-3333-4333-8333-333333333333" };
const uploadFile = (file: File, options: Partial<UploadFileOptions> = {}) =>
  uploadFileWith(file, { entity: ENTITY, ...options });

const confirmed = { data: { data: { confirmed: true }, error: null }, error: null };

describe("uploadFile", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(imageCompression).mockImplementation((file: File) => Promise.resolve(file));
    mockInvoke.mockResolvedValue(confirmed);
    mockStorageFrom.mockReturnValue({ uploadToSignedUrl: mockUploadToSignedUrl });
  });

  it.each(["bad", `org_${UUID}`, `file_${UUID.toUpperCase()}`, `file_${UUID}\n`])(
    "rejects an invalid target %j before sending bytes",
    async (fileId) => {
      mockUploadToSignedUrl.mockResolvedValue({ error: null });
      mockInvoke.mockResolvedValueOnce({
        data: { data: { token: "tok", path: "uid/general/x.pdf", fileId }, error: null },
        error: null,
      });
      await expect(uploadFile(makeFile())).rejects.toThrow();
      expect(mockUploadToSignedUrl).not.toHaveBeenCalled();
      expect(mockInvoke).toHaveBeenCalledTimes(1);
    },
  );

  it.each([UUID, UUID.toUpperCase(), FILE_ID])("preserves upload identifier %s", async (fileId) => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok123", path: "uid/general/abc.pdf", fileId },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("test.pdf", "application/pdf", 2048);
    const result = await uploadFile(file);

    expect(result).toEqual({ fileId, path: "uid/general/abc.pdf" });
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
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: FILE_ID },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeJpegFile();
    const result = await uploadFile(file);

    expect(result.fileId).toBe(FILE_ID);
  });

  it("accepts PNG with valid magic bytes (real validateImageMagicBytes)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.png", fileId: FILE_ID },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makePngFile();
    const result = await uploadFile(file);

    expect(result.fileId).toBe(FILE_ID);
  });

  it("skips magic-byte check for non-image MIME types (PDF succeeds without magic bytes)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/general/doc.pdf", fileId: FILE_ID },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("doc.pdf", "application/pdf", 512);
    const result = await uploadFile(file);

    expect(result.fileId).toBe(FILE_ID);
  });

  it("calls browser-image-compression for images when compressIfImage is true (default)", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: FILE_ID },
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
        data: { token: "tok", path: "uid/avatars/img.jpg", fileId: FILE_ID },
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
      data: { data: { token: "tok", path: "uid/general/doc.pdf", fileId: FILE_ID }, error: null },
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
    ["signed_url_failed", 500, "unavailable"],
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
        data: { token: "tok", path: "uid/general/doc.pdf", fileId: FILE_ID },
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
      data: { data: { token: "tok", path: "uid/general/x.pdf", fileId: FILE_ID }, error: null },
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

  it("links the file to its record only after storage accepted it", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/documents/x.pdf", fileId: FILE_ID }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    await uploadFile(makeFile("Año 1.pdf"));

    expect(mockInvoke.mock.calls).toEqual([
      [
        "storage-create-upload-url",
        {
          body: {
            bucket: "files",
            fileName: "Año 1.pdf",
            mimeType: "application/pdf",
            fileSize: 1024,
            entityType: ENTITY.type,
          },
        },
      ],
      [
        "storage-confirm-file",
        { body: { fileId: FILE_ID, entityType: ENTITY.type, entityId: ENTITY.id } },
      ],
    ]);
    const [, confirmation = 0] = mockInvoke.mock.invocationCallOrder;
    expect(mockUploadToSignedUrl.mock.invocationCallOrder[0]).toBeLessThan(confirmation);
  });

  it("does not link a file that storage refused", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/documents/x.pdf", fileId: FILE_ID }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: { statusCode: "413" } });

    await expect(uploadFile(makeFile())).rejects.toMatchObject({ code: "file_too_large" });
    expect(mockInvoke).toHaveBeenCalledOnce();
  });

  it("sends the original name even when the photo is compressed to another file", async () => {
    vi.mocked(imageCompression).mockResolvedValue(new File(["x"], "blob", { type: "image/webp" }));
    await uploadFile(makeJpegFile("Playa.jpg")).catch(() => undefined);

    expect(mockInvoke.mock.calls[0]?.[1].body).toMatchObject({
      fileName: "Playa.jpg",
      mimeType: "image/webp",
    });
  });

  it.each([
    ["upload_incomplete", "upload_incomplete"],
    ["already_confirmed_different", "conflict"],
    ["not_found", "not_found"],
  ])("explains the %s that the last step answers", async (code, expected) => {
    mockInvoke
      .mockResolvedValueOnce({
        data: { data: { token: "tok", path: "uid/documents/x.pdf", fileId: FILE_ID }, error: null },
        error: null,
      })
      .mockResolvedValueOnce(refusal(code, 409));
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    await expect(uploadFile(makeFile())).rejects.toMatchObject({ code: expected });
  });

  describe("when the upload answers with a failure", () => {
    const answer = (statusCode: string) => ({
      error: Object.assign(new Error("raw"), { status: 400, statusCode }),
    });

    async function uploadThrough(...answers: unknown[]) {
      vi.useFakeTimers();
      mockInvoke.mockResolvedValueOnce({
        data: { data: { token: "tok", path: "uid/general/a.pdf", fileId: FILE_ID }, error: null },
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
        fileId: FILE_ID,
      });
      expect(mockUploadToSignedUrl).toHaveBeenCalledTimes(2);
    });

    it("accepts that an earlier attempt already stored the file", async () => {
      expect(await uploadThrough(answer("503"), answer("409"))).toMatchObject({
        fileId: FILE_ID,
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

describe("deleteFile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resolves when EF returns success", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { deleted: true }, error: null },
      error: null,
    });

    await expect(deleteFile(FILE_ID)).resolves.toBeUndefined();

    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-delete-file",
      expect.objectContaining({ body: { fileId: FILE_ID } }),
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
