/**
 * Unit tests for performLogout().
 * P0 — logout is part of the auth flow; silently failing would leave sessions active.
 *
 * The function is best-effort: it swallows errors so callers always proceed to redirect.
 * Tests verify that signOut() is called and that exceptions do NOT propagate.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockSignOut } = vi.hoisted(() => ({
  mockSignOut: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    auth: { signOut: mockSignOut },
  })),
}));

import { performLogout } from "@/lib/auth/logout";

describe("performLogout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls supabase.auth.signOut()", async () => {
    mockSignOut.mockResolvedValue({});

    await performLogout();

    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("resolves without throwing when signOut succeeds", async () => {
    mockSignOut.mockResolvedValue({});

    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("resolves without throwing when signOut rejects (best-effort logout)", async () => {
    mockSignOut.mockRejectedValue(new Error("Network error during logout"));

    // Must NOT throw — callers depend on this for unconditional redirect
    await expect(performLogout()).resolves.toBeUndefined();
  });

  it("resolves without throwing when signOut throws synchronously", async () => {
    mockSignOut.mockImplementation(() => {
      throw new Error("Synchronous client error");
    });

    await expect(performLogout()).resolves.toBeUndefined();
  });
});
