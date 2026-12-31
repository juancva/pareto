import { describe, it, expect, vi, beforeEach } from "vitest";

const mockInvoke = vi.fn();
const mockConfirm = vi.fn();
const mockRpc = vi.fn();
const mockUploadToSignedUrl = vi.fn();
const mockStorageFrom = vi.fn().mockReturnValue({
  uploadToSignedUrl: mockUploadToSignedUrl,
});

vi.mock("@repo/db", () => ({
  createClient: () => ({
    functions: { invoke: mockInvoke },
    rpc: mockRpc,
    storage: { from: mockStorageFrom },
  }),
}));

vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

import { makeJpegFile, makePhoto } from "./photos";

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
import { uploadFile, deleteFile } from "../src/index";

const FILE_ID = "abcdef12-3333-4333-8333-333333333333";

describe("uploadFile", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(imageCompression).mockImplementation((file: File) => Promise.resolve(file));
    mockConfirm.mockResolvedValue({ data: { confirmed: true }, error: null });
    mockRpc.mockReturnValue({ abortSignal: mockConfirm });
    mockStorageFrom.mockReturnValue({ uploadToSignedUrl: mockUploadToSignedUrl });
  });

  it.each(["bad", `file_${FILE_ID}`, `${FILE_ID}\n`])(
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

  it("stores the file where the function said, and answers with its ID", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        data: { token: "tok123", path: "uid/general/abc.pdf", fileId: FILE_ID },
        error: null,
      },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    const file = makeFile("test.pdf", "application/pdf", 2048);
    const result = await uploadFile(file);

    expect(result).toEqual({ fileId: FILE_ID, path: "uid/general/abc.pdf" });
    expect(mockInvoke).toHaveBeenCalledWith(
      "storage-create-upload-url",
      expect.objectContaining({
        body: expect.objectContaining({ mimeType: "application/pdf" }),
      }),
    );
    expect(mockStorageFrom).toHaveBeenCalledWith("files");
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

  it("rejects a file that only says it is an image", async () => {
    await expect(uploadFile(makePhoto(["not an image"]))).rejects.toThrow("not a valid image");
    expect(mockInvoke).not.toHaveBeenCalled();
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

  it("confirms the file only after storage accepted it", async () => {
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
            fileName: "Año 1.pdf",
            mimeType: "application/pdf",
            fileSize: 1024,
          },
          signal: expect.any(AbortSignal),
        },
      ],
    ]);
    expect(mockRpc.mock.calls).toEqual([["confirm_user_file", { p_file_id: FILE_ID }]]);
    const [confirmation = 0] = mockRpc.mock.invocationCallOrder;
    expect(mockUploadToSignedUrl.mock.invocationCallOrder[0]).toBeLessThan(confirmation);
  });

  it("does not confirm a file that storage refused", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/documents/x.pdf", fileId: FILE_ID }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: { statusCode: "413" } });

    await expect(uploadFile(makeFile())).rejects.toMatchObject({ code: "file_too_large" });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["the smaller compressed copy", new File(["x"], "blob", { type: "image/webp" }), true],
    ["the original when compressing makes it larger", new File(["x".repeat(99)], "blob"), false],
  ])("uploads %s under the original name", async (_what, compressed, isSmaller) => {
    const original = makeJpegFile("Playa.jpg");
    const uploaded = isSmaller ? compressed : original;
    vi.mocked(imageCompression).mockResolvedValue(compressed);
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/x", fileId: FILE_ID }, error: null },
      error: null,
    });
    mockUploadToSignedUrl.mockResolvedValueOnce({ error: null });

    await uploadFile(original);

    expect(mockInvoke.mock.calls[0]?.[1].body).toEqual({
      fileName: "Playa.jpg",
      mimeType: uploaded.type,
      fileSize: uploaded.size,
    });
    const [, , sent, options] = mockUploadToSignedUrl.mock.calls[0] ?? [];
    expect(sent).toBe(uploaded);
    expect(options).toEqual({ contentType: uploaded.type });
  });

  it.each([
    ["55000", "upload_incomplete"],
    ["P0002", "not_found"],
  ])("explains the %s that the last step answers", async (code, expected) => {
    mockInvoke.mockResolvedValueOnce({
      data: { data: { token: "tok", path: "uid/documents/x.pdf", fileId: FILE_ID }, error: null },
      error: null,
    });
    mockConfirm.mockResolvedValueOnce({ data: null, error: { code, message: "raw" } });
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
      for (const each of answers) mockUploadToSignedUrl.mockReturnValueOnce(Promise.resolve(each));
      const outcome = uploadFile(makeFile()).catch((error: unknown) => error);
      await vi.runAllTimersAsync();
      vi.useRealTimers();
      return outcome;
    }

    it.each(["503", "408", "429"])("tries again after a %s", async (status) => {
      expect(await uploadThrough(answer(status), { error: null })).toMatchObject({
        fileId: FILE_ID,
      });
      expect(mockUploadToSignedUrl).toHaveBeenCalledTimes(2);
    });

    it("accepts that an earlier attempt already stored the file", async () => {
      expect(await uploadThrough(answer("503"), answer("409"))).toMatchObject({
        fileId: FILE_ID,
      });
    });

    it("does not take an occupied path for its own file on the first attempt", async () => {
      expect(await uploadThrough(answer("409"))).toMatchObject({ code: "unexpected" });
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("gives a large file the minutes that a slow connection needs", async () => {
      vi.useFakeTimers();
      mockInvoke.mockResolvedValueOnce({
        data: { data: { token: "tok", path: "uid/a.pdf", fileId: FILE_ID }, error: null },
        error: null,
      });
      mockUploadToSignedUrl.mockReturnValueOnce(
        new Promise((resolve) => setTimeout(() => resolve({ error: null }), 120_000)),
      );
      const large = makeFile("a.pdf", "application/pdf", 20 * 1_048_576);
      const outcome = uploadFile(large).catch((error: unknown) => error);
      await vi.runAllTimersAsync();
      vi.useRealTimers();
      expect(await outcome).toMatchObject({ fileId: FILE_ID });
    });

    it("starts no second transfer while one that ran out of time goes on", async () => {
      expect(await uploadThrough(new Promise(() => {}))).toMatchObject({ code: "upload_timeout" });
      expect(mockUploadToSignedUrl).toHaveBeenCalledOnce();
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

  it("cancels the request when the time runs out", async () => {
    vi.useFakeTimers();
    try {
      mockInvoke.mockReturnValueOnce(new Promise(() => {}));
      const refused = expect(deleteFile("f-id")).rejects.toMatchObject({ code: "upload_timeout" });
      const { signal } = mockInvoke.mock.calls[0]![1];
      expect(signal).toMatchObject({ aborted: false });

      await vi.runAllTimersAsync();

      await refused;
      expect(signal).toMatchObject({ aborted: true });
    } finally {
      vi.useRealTimers();
    }
  });
});
