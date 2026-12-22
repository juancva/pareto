import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockUpload, mockGetPublicUrl, mockGetSession, mockList, mockRemove, mockRpc } = vi.hoisted(
  () => ({
    mockUpload: vi.fn().mockResolvedValue({ error: null }),
    mockGetPublicUrl: vi.fn(() => ({ data: { publicUrl: "" } })),
    mockGetSession: vi.fn().mockResolvedValue({
      data: { session: { access_token: "test-token" } },
    }),
    mockList: vi.fn(),
    mockRemove: vi.fn(),
    mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
);

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    auth: { getSession: mockGetSession },
    rpc: mockRpc,
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
        list: mockList,
        remove: mockRemove,
      })),
    },
  })),
}));

vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

import { uploadAvatar, removeOlderAvatars, getPublicAvatarUrl } from "./avatar";
import { makeJpegFile, makePngFile, withArrayBuffer } from "./_internal/test-helpers";

const reportLogFailure = vi.fn();

describe("uploadAvatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "test-token" } },
    });
  });

  it("puts the photo in a new file of the user's folder, so the current photo stays until the profile is saved", async () => {
    await uploadAvatar(makeJpegFile(), "user-123", reportLogFailure);

    expect(mockUpload).toHaveBeenCalledWith(
      expect.stringMatching(/^user-123\/[0-9a-f-]{36}\.webp$/),
      expect.any(File),
      expect.objectContaining({ upsert: false, contentType: "image/webp" }),
    );
  });

  it("lets caches keep it one minute, so a removed photo soon stops being served", async () => {
    await uploadAvatar(makeJpegFile(), "user-123", reportLogFailure);

    expect(mockUpload).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(File),
      expect.objectContaining({ cacheControl: "60" }),
    );
  });

  it("returns the storage path after a successful upload", async () => {
    const path = await uploadAvatar(makeJpegFile(), "user-123", reportLogFailure);
    expect(path).toBe(mockUpload.mock.calls[0][0]);
  });

  it("never shows the raw text of a storage error", async () => {
    const storageError = Object.assign(new Error("Bucket not found"), { statusCode: "404" });
    mockUpload.mockResolvedValue({ error: storageError });

    await expect(uploadAvatar(makeJpegFile(), "user-123", reportLogFailure)).rejects.toMatchObject({
      code: "unexpected",
      message: "Something went wrong. Please try again.",
      cause: storageError,
    });
  });

  it("throws when file has invalid magic bytes", async () => {
    const fakeBytes = new TextEncoder().encode("not an image");
    const fakeFile = withArrayBuffer(
      new File([fakeBytes], "fake.jpg", { type: "image/jpeg" }),
      new Uint8Array(fakeBytes),
    );

    await expect(uploadAvatar(fakeFile, "user-123", reportLogFailure)).rejects.toThrow(
      "File is not a valid image",
    );
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("accepts a PNG file with valid magic bytes", async () => {
    await uploadAvatar(makePngFile(), "user-456", reportLogFailure);

    expect(mockUpload).toHaveBeenCalledWith(
      expect.stringContaining("user-456/"),
      expect.any(File),
      expect.any(Object),
    );
  });

  it("retries upload on transient failure and succeeds on second attempt", async () => {
    vi.useFakeTimers();
    mockUpload
      .mockResolvedValueOnce({ error: { name: "StorageUnknownError", message: "network down" } })
      .mockResolvedValueOnce({ error: null });

    const promise = uploadAvatar(makeJpegFile(), "user-retry", reportLogFailure);
    await vi.advanceTimersByTimeAsync(1100);
    await promise;

    expect(mockUpload).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("logs a success outcome via log_storage_integration after upload", async () => {
    await uploadAvatar(makeJpegFile(), "user-123", reportLogFailure);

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

    await expect(uploadAvatar(makeJpegFile(), "user-123", reportLogFailure)).rejects.toThrow();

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

    await expect(uploadAvatar(fakeFile, "user-123", reportLogFailure)).rejects.toThrow();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("upload still succeeds when the logging RPC rejects (outhouse principle)", async () => {
    mockRpc.mockRejectedValue(new Error("rpc down"));

    const path = await uploadAvatar(makeJpegFile(), "user-123", reportLogFailure);
    expect(path).toBe(mockUpload.mock.calls[0][0]);
  });
});

describe("removeOlderAvatars", () => {
  const stored = (name: string, second: number) => ({
    name,
    created_at: `2026-01-01T00:00:0${second}Z`,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockRemove.mockResolvedValue({ error: null });
  });

  it("removes what the saved photo replaced and keeps one that another tab is uploading", async () => {
    mockList.mockResolvedValue({
      data: [stored("avatar.webp", 1), stored("saved.webp", 2), stored("newer.webp", 3)],
      error: null,
    });

    await removeOlderAvatars("user-123", "user-123/saved.webp");
    expect(mockRemove).toHaveBeenCalledExactlyOnceWith(["user-123/avatar.webp"]);
  });

  it.each([
    ["it is the only one", [stored("saved.webp", 2)]],
    ["the saved photo is not in the list", [stored("avatar.webp", 1)]],
  ])("removes nothing when %s", async (_when, data) => {
    mockList.mockResolvedValue({ data, error: null });
    await removeOlderAvatars("user-123", "user-123/saved.webp");
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("says so when an old photo could not be removed", async () => {
    mockList.mockResolvedValue({ data: null, error: { statusCode: "403", message: "raw" } });
    await expect(removeOlderAvatars("user-123", "user-123/saved.webp")).rejects.toMatchObject({
      code: "forbidden",
    });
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
