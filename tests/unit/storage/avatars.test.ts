/**
 * Unit tests for lib/storage/avatars.ts helpers.
 * Mocks Supabase browser client and browser-image-compression at module boundary.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Hoisted mocks (must be declared before imports) ---

const { mockUpload } = vi.hoisted(() => ({
  mockUpload: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
      })),
    },
  })),
}));

vi.mock("browser-image-compression", () => ({
  default: vi.fn((file: File) => Promise.resolve(file)),
}));

import { uploadAvatar, removeAvatar } from "@/lib/storage/avatars";

describe("uploadAvatar", () => {
  const mockFile = new File(["pixel"], "photo.jpg", { type: "image/jpeg" });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
  });

  it("should call storage.upload with the correct path and upsert option", async () => {
    await uploadAvatar(mockFile, "user-123");

    expect(mockUpload).toHaveBeenCalledWith(
      "user-123/avatar.webp",
      expect.any(File),
      expect.objectContaining({ upsert: true, contentType: "image/webp" }),
    );
  });

  it("should return the storage path after a successful upload", async () => {
    const path = await uploadAvatar(mockFile, "user-123");

    expect(path).toBe("user-123/avatar.webp");
  });

  it("should throw when storage returns an error", async () => {
    const storageError = new Error("Storage quota exceeded");
    mockUpload.mockResolvedValue({ error: storageError });

    await expect(uploadAvatar(mockFile, "user-123")).rejects.toThrow("Storage quota exceeded");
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
