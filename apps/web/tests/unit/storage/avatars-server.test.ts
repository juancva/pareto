import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockCreateSignedUrl } = vi.hoisted(() => ({
  mockCreateSignedUrl: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: mockCreateSignedUrl,
      })),
    },
  })),
}));

vi.mock("@/lib/logging", () => ({
  logError: vi.fn(),
}));

import { getAvatarSignedUrl } from "@/lib/storage/avatars-server";

describe("getAvatarSignedUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns signed URL on success", async () => {
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://cdn.example.com/signed/avatar.webp?token=abc" },
      error: null,
    });

    const url = await getAvatarSignedUrl("user-123/avatar.webp");

    expect(url).toBe("https://cdn.example.com/signed/avatar.webp?token=abc");
    expect(mockCreateSignedUrl).toHaveBeenCalledWith("user-123/avatar.webp", 3600);
  });

  it("returns null and logs error on failure", async () => {
    mockCreateSignedUrl.mockResolvedValue({
      data: null,
      error: { message: "Bucket not found" },
    });

    const { logError } = await import("@/lib/logging");
    const url = await getAvatarSignedUrl("user-123/avatar.webp");

    expect(url).toBeNull();
    expect(logError).toHaveBeenCalledWith("storage.avatar.signed_url_failed", "Bucket not found", {
      avatarPath: "user-123/avatar.webp",
    });
  });
});
