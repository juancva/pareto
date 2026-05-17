/**
 * Unit tests for packages/storage/src/avatar.ts
 * P2 — storage utility coverage.
 * Ported from apps/web/tests/unit/storage/avatars.test.ts.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockUpload, mockGetPublicUrl } = vi.hoisted(() => ({
  mockUpload: vi.fn().mockResolvedValue({ error: null }),
  mockGetPublicUrl: vi.fn(() => ({ data: { publicUrl: "" } })),
}));

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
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

import { uploadAvatar, getClientSignedUrl, getPublicAvatarUrl } from "./avatar";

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

describe("uploadAvatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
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

describe("getClientSignedUrl (deprecated)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("delegates to getPublicAvatarUrl", async () => {
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
    });

    const url = await getClientSignedUrl("user-123/avatar.webp");

    expect(url).toBe("https://cdn.example.com/avatars/user-123/avatar.webp");
    expect(mockGetPublicUrl).toHaveBeenCalledWith("user-123/avatar.webp");
  });
});
