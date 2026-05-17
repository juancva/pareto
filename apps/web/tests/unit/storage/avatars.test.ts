/**
 * Unit tests for lib/storage/avatars.ts helpers.
 * Mocks Supabase browser client and browser-image-compression at module boundary.
 * P2: storage utility coverage.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Hoisted mocks (must be declared before imports) ---

const { mockUpload, mockCreateSignedUrl, mockGetPublicUrl } = vi.hoisted(() => ({
  mockUpload: vi.fn().mockResolvedValue({ error: null }),
  mockCreateSignedUrl: vi.fn(),
  mockGetPublicUrl: vi.fn(() => ({ data: { publicUrl: "" } })),
}));

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
        createSignedUrl: mockCreateSignedUrl,
        getPublicUrl: mockGetPublicUrl,
      })),
    },
  })),
}));

vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

import { uploadAvatar, getClientSignedUrl, getPublicAvatarUrl } from "@/lib/storage/avatars";

/**
 * jsdom's File polyfill does not chain `slice().arrayBuffer()` reliably.
 * Wrap the file so the helper's magic-byte read resolves with a real ArrayBuffer.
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

// JPEG magic bytes: 0xFF 0xD8 0xFF followed by padding
function makeJpegFile(name = "photo.jpg"): File {
  const header = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], name, { type: "image/jpeg" }), header);
}

// PNG magic bytes: 0x89 0x50 0x4E 0x47 ...
function makePngFile(name = "photo.png"): File {
  const header = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], name, { type: "image/png" }), header);
}

describe("uploadAvatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
  });

  it("should call storage.upload with the correct path and upsert option", async () => {
    const mockFile = makeJpegFile();
    await uploadAvatar(mockFile, "user-123");

    expect(mockUpload).toHaveBeenCalledWith(
      "user-123/avatar.webp",
      expect.any(File),
      expect.objectContaining({ upsert: true, contentType: "image/webp" }),
    );
  });

  it("should return the storage path after a successful upload", async () => {
    const mockFile = makeJpegFile();
    const path = await uploadAvatar(mockFile, "user-123");

    expect(path).toBe("user-123/avatar.webp");
  });

  it("should throw when storage returns an error", async () => {
    // Storage errors are mapped to user-friendly messages by toUploadUserMessage.
    // "Storage quota exceeded" matches no known pattern, so falls back to the default.
    const storageError = new Error("Storage quota exceeded");
    mockUpload.mockResolvedValue({ error: storageError });

    const mockFile = makeJpegFile();
    await expect(uploadAvatar(mockFile, "user-123")).rejects.toThrow(
      "Upload failed. Please try again.",
    );
  });

  it("should throw when file has invalid magic bytes (not a real image)", async () => {
    const fakeBytes = new TextEncoder().encode("not an image content");
    const fakeFile = withArrayBuffer(
      new File([fakeBytes], "fake.jpg", { type: "image/jpeg" }),
      fakeBytes,
    );

    await expect(uploadAvatar(fakeFile, "user-123")).rejects.toThrow("File is not a valid image");
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("should accept a PNG file with valid magic bytes", async () => {
    const pngFile = makePngFile();
    await uploadAvatar(pngFile, "user-456");

    expect(mockUpload).toHaveBeenCalledWith(
      "user-456/avatar.webp",
      expect.any(File),
      expect.objectContaining({ upsert: true }),
    );
  });
});

describe("getPublicAvatarUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the public URL from storage.getPublicUrl", () => {
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
    });

    const url = getPublicAvatarUrl("user-123/avatar.webp");

    expect(url).toBe("https://cdn.example.com/avatars/user-123/avatar.webp");
    expect(mockGetPublicUrl).toHaveBeenCalledWith("user-123/avatar.webp");
  });
});

// The exported `getClientSignedUrl` is deprecated and delegates to
// getPublicAvatarUrl. One regression test pins the delegation so removing
// the deprecated wrapper later is a deliberate decision, not silent drift.

describe("getClientSignedUrl (deprecated)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates to getPublicAvatarUrl (no longer signs)", async () => {
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
    });

    const url = await getClientSignedUrl("user-123/avatar.webp");

    expect(url).toBe("https://cdn.example.com/avatars/user-123/avatar.webp");
    expect(mockGetPublicUrl).toHaveBeenCalledWith("user-123/avatar.webp");
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });
});

// removeAvatar was removed: avatar files are preserved in storage by design.
// Callers set avatar_url to null via RPC instead.
