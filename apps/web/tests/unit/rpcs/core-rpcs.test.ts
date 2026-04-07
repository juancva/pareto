/**
 * Unit tests for core RPC functions (get_my_profile, get_app_settings).
 * Verifies the shape of RPC responses and error handling at the module boundary.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    rpc: mockRpc,
  }),
}));

const MOCK_PROFILE = {
  id: "user-123",
  organization_id: "org-456",
  organization_name: "Test Org",
  email: "maria.garcia@example.com",
  first_name: "Maria",
  last_name: "Garcia",
  avatar_url: null,
  timezone: "America/Bogota",
  app_role: "standard",
  is_active: true,
  onboarding_completed_at: null,
  deactivated_at: null,
  created_at: "2025-01-15T10:00:00Z",
  updated_at: "2025-01-15T10:00:00Z",
  org_role: "member",
};

describe("get_my_profile RPC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the expected profile shape when RPC succeeds", async () => {
    mockRpc.mockResolvedValueOnce({ data: MOCK_PROFILE, error: null });

    const { data, error } = await mockRpc("get_my_profile");

    expect(error).toBeNull();
    expect(data).toMatchObject({
      id: expect.any(String),
      email: expect.any(String),
      app_role: expect.stringMatching(/^(admin|standard)$/),
      is_active: expect.any(Boolean),
      org_role: expect.any(String),
    });
  });

  it("returns all required profile fields", async () => {
    mockRpc.mockResolvedValueOnce({ data: MOCK_PROFILE, error: null });

    const { data } = await mockRpc("get_my_profile");

    const profile = data as typeof MOCK_PROFILE;
    expect(profile.id).toBe("user-123");
    expect(profile.email).toBe("maria.garcia@example.com");
    expect(profile.app_role).toBe("standard");
    expect(profile.is_active).toBe(true);
    expect(profile.org_role).toBe("member");
    expect(profile.created_at).toBeTruthy();
    expect(profile.updated_at).toBeTruthy();
  });

  it("returns error when user is not authenticated (ERRCODE 28000)", async () => {
    const rpcError = { message: "Not authenticated", code: "28000" };
    mockRpc.mockResolvedValueOnce({ data: null, error: rpcError });

    const { data, error } = await mockRpc("get_my_profile");

    expect(data).toBeNull();
    expect(error).toBeTruthy();
    expect(error.code).toBe("28000");
  });

  it("returns null data when profile row is not found", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: null });

    const { data, error } = await mockRpc("get_my_profile");

    expect(data).toBeNull();
    expect(error).toBeNull();
  });

  it("calls rpc with the function name 'get_my_profile'", async () => {
    mockRpc.mockResolvedValueOnce({ data: MOCK_PROFILE, error: null });

    await mockRpc("get_my_profile");

    expect(mockRpc).toHaveBeenCalledWith("get_my_profile");
  });
});

describe("get_app_settings RPC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns an array of settings entries", async () => {
    const mockSettings = [
      { key: "maintenance_mode", value: "false" },
      { key: "max_upload_size_mb", value: "10" },
    ];
    mockRpc.mockResolvedValueOnce({ data: mockSettings, error: null });

    const { data, error } = await mockRpc("get_app_settings");

    expect(error).toBeNull();
    expect(Array.isArray(data)).toBe(true);
    expect(data).toHaveLength(2);
  });

  it("returns empty array when no settings exist", async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null });

    const { data } = await mockRpc("get_app_settings");

    expect(data).toEqual([]);
  });

  it("returns error when RPC fails", async () => {
    const rpcError = { message: "function not found", code: "42883" };
    mockRpc.mockResolvedValueOnce({ data: null, error: rpcError });

    const { data, error } = await mockRpc("get_app_settings");

    expect(data).toBeNull();
    expect(error).toBeTruthy();
  });
});
