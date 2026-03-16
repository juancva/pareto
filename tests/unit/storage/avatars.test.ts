/**
 * Unit tests for lib/storage/avatars.ts helpers.
 * Mocks Supabase browser client and browser-image-compression at module boundary.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Hoisted mocks (must be declared before imports) ---

const { mockUpload, mockGetPublicUrl, mockGetUser } = vi.hoisted(() => ({
  mockUpload: vi.fn().mockResolvedValue({ error: null }),
  mockGetPublicUrl: vi.fn().mockReturnValue({
    data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
  }),
  mockGetUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-123" } } }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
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

import { uploadAvatar, removeAvatar, getAvatarPublicUrl } from "@/lib/storage/avatars";

describe("getAvatarPublicUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
    });
  });

  it("should return the public URL for the user's avatar", () => {
    const url = getAvatarPublicUrl("user-123");

    expect(url).toBe("https://cdn.example.com/avatars/user-123/avatar.webp");
  });

  it("should call getPublicUrl with the correct path", () => {
    getAvatarPublicUrl("user-456");

    expect(mockGetPublicUrl).toHaveBeenCalledWith("user-456/avatar.webp");
  });
});

describe("uploadAvatar", () => {
  const mockFile = new File(["pixel"], "photo.jpg", { type: "image/jpeg" });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
    mockGetPublicUrl.mockReturnValue({
      data: { publicUrl: "https://cdn.example.com/avatars/user-123/avatar.webp" },
    });
  });

  it("should call storage.upload with the correct path and upsert option", async () => {
    await uploadAvatar(mockFile);

    expect(mockUpload).toHaveBeenCalledWith(
      "user-123/avatar.webp",
      expect.any(File),
      expect.objectContaining({ upsert: true, contentType: "image/webp" }),
    );
  });

  it("should return the public URL after a successful upload", async () => {
    const url = await uploadAvatar(mockFile);

    expect(url).toBe("https://cdn.example.com/avatars/user-123/avatar.webp");
  });

  it("should throw when storage returns an error", async () => {
    const storageError = new Error("Storage quota exceeded");
    mockUpload.mockResolvedValue({ error: storageError });

    await expect(uploadAvatar(mockFile)).rejects.toThrow(
      "Storage quota exceeded",
    );
  });
});

describe("removeAvatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should resolve without error (no-op on storage)", async () => {
    await expect(removeAvatar("user-123")).resolves.toBeUndefined();
  });

  it("should not call storage upload or remove", async () => {
    await removeAvatar("user-123");

    expect(mockUpload).not.toHaveBeenCalled();
  });
});
