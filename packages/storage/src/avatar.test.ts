import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockUpload, mockGetPublicUrl, mockGetSession, mockList, mockRemove, mockRpc } = vi.hoisted(
  () => ({
    mockUpload: vi.fn().mockResolvedValue({ error: null }),
    mockGetPublicUrl: vi.fn((_path: string) => ({ data: { publicUrl: "" } })),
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

import {
  uploadAvatar,
  removeUnsavedAvatar,
  removeUnusedAvatars,
  getPublicAvatarUrl,
} from "./avatar";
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
    expect(path).toBe(mockUpload.mock.calls[0]?.[0]);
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
    expect(path).toBe(mockUpload.mock.calls[0]?.[0]);
  });
});

describe("the photos that nobody uses", () => {
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const stored = (name: string, minutes: number) => ({ name, created_at: minutesAgo(minutes) });
  const urlOf = (path: string) => `https://cdn.example.com/avatars/${path}`;
  const savedIs = (path: string | null) =>
    vi.fn().mockResolvedValue(path && `${urlOf(path)}?v=2026-01-01`);

  beforeEach(() => {
    vi.clearAllMocks();
    mockRemove.mockResolvedValue({ error: null });
    mockGetPublicUrl.mockImplementation((path: string) => ({ data: { publicUrl: urlOf(path) } }));
  });

  const replace = (readSavedUrl: () => Promise<string | null>, savedPath: string | null) =>
    removeUnusedAvatars({
      userId: "user-123",
      savedPath,
      replacedUrl: "https://cdn.example.com/avatars/user-123/replaced.webp?v=1",
      readSavedUrl,
    });

  const FILES = [
    stored("old.webp", 11),
    stored("replaced.webp", 1),
    stored("another-tab.webp", 9),
    stored("saved.webp", 20),
  ];

  it("removes the replaced photo and older ones, and keeps one that another tab is uploading", async () => {
    mockList.mockResolvedValue({ data: FILES, error: null });
    await replace(savedIs("user-123/saved.webp"), "user-123/saved.webp");
    expect(mockRemove).toHaveBeenCalledExactlyOnceWith([
      "user-123/old.webp",
      "user-123/replaced.webp",
    ]);
  });

  it("removes the stored photos once the profile has none", async () => {
    mockList.mockResolvedValue({ data: [FILES[1], FILES[2]], error: null });
    await replace(savedIs(null), null);
    expect(mockRemove).toHaveBeenCalledExactlyOnceWith(["user-123/replaced.webp"]);
  });

  it.each([
    ["the profile now has another photo", "user-123/another-tab.webp"],
    ["the profile now has no photo", null],
  ])("removes nothing when %s", async (_when, current) => {
    mockList.mockResolvedValue({ data: FILES, error: null });
    await replace(savedIs(current), "user-123/saved.webp");
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("removes nothing when there is nothing else, or the profile cannot be read", async () => {
    mockList.mockResolvedValue({ data: [FILES[3]], error: null });
    await replace(savedIs("user-123/saved.webp"), "user-123/saved.webp");
    mockList.mockResolvedValue({ data: FILES, error: null });
    const unreadable = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(replace(unreadable, "user-123/saved.webp")).rejects.toThrow("offline");
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("says so when the photos cannot be listed", async () => {
    mockList.mockResolvedValue({ data: null, error: { statusCode: "403", message: "raw" } });
    await expect(replace(savedIs(null), null)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("removes an uploaded photo that the profile did not take", async () => {
    await removeUnsavedAvatar("user-123/new.webp", savedIs("user-123/saved.webp"));
    expect(mockRemove).toHaveBeenCalledExactlyOnceWith(["user-123/new.webp"]);
  });

  it("keeps it when the save did arrive and only its answer was lost", async () => {
    await removeUnsavedAvatar("user-123/new.webp", savedIs("user-123/new.webp"));
    expect(mockRemove).not.toHaveBeenCalled();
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
