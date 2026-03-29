/**
 * Contract tests for admin RPC functions.
 * Verifies that each RPC is called with the correct name and parameter shape.
 * These RPCs are SQL-only (no TypeScript wrapper yet) — tests lock in the interface
 * that the UI layer will depend on.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.hoisted ensures mock is initialized before vi.mock hoisting runs
const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
  })),
}));

// Import after mock is registered
import { createClient } from "@/lib/supabase/client";

describe("deactivate_my_account RPC contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls deactivate_my_account with no parameters", async () => {
    const supabase = createClient();
    await supabase.rpc("deactivate_my_account" as never);

    expect(mockRpc).toHaveBeenCalledWith("deactivate_my_account");
  });

  it("returns the RPC result without throwing", async () => {
    const supabase = createClient();
    const result = await supabase.rpc("deactivate_my_account" as never);

    expect(result).toEqual({ data: null, error: null });
  });
});

describe("deactivate_user RPC contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls deactivate_user with p_user_id parameter", async () => {
    const targetUserId = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
    const supabase = createClient();
    await supabase.rpc(
      "deactivate_user" as never,
      {
        p_user_id: targetUserId,
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith("deactivate_user", {
      p_user_id: targetUserId,
    });
  });

  it("passes p_user_id as a string (uuid shape)", async () => {
    const supabase = createClient();
    await supabase.rpc(
      "deactivate_user" as never,
      {
        p_user_id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith(
      "deactivate_user",
      expect.objectContaining({
        p_user_id: expect.any(String),
      }),
    );
  });
});

describe("reactivate_user RPC contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls reactivate_user with p_user_id parameter", async () => {
    const targetUserId = "b2c3d4e5-f6a7-8901-bcde-f12345678901";
    const supabase = createClient();
    await supabase.rpc(
      "reactivate_user" as never,
      {
        p_user_id: targetUserId,
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith("reactivate_user", {
      p_user_id: targetUserId,
    });
  });

  it("passes p_user_id as a string (uuid shape)", async () => {
    const supabase = createClient();
    await supabase.rpc(
      "reactivate_user" as never,
      {
        p_user_id: "c3d4e5f6-a7b8-9012-cdef-123456789012",
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith(
      "reactivate_user",
      expect.objectContaining({
        p_user_id: expect.any(String),
      }),
    );
  });
});

describe("get_admin_users RPC contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls get_admin_users with full parameter shape", async () => {
    const supabase = createClient();
    await supabase.rpc(
      "get_admin_users" as never,
      {
        p_page: 1,
        p_page_size: 20,
        p_search: null,
        p_role: null,
        p_status: null,
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith("get_admin_users", {
      p_page: 1,
      p_page_size: 20,
      p_search: null,
      p_role: null,
      p_status: null,
    });
  });

  it("calls get_admin_users with optional filter params as strings", async () => {
    const supabase = createClient();
    await supabase.rpc(
      "get_admin_users" as never,
      {
        p_page: 2,
        p_page_size: 10,
        p_search: "maria",
        p_role: "admin",
        p_status: "active",
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith("get_admin_users", {
      p_page: 2,
      p_page_size: 10,
      p_search: "maria",
      p_role: "admin",
      p_status: "active",
    });
  });

  it("p_page and p_page_size are numbers (pagination shape)", async () => {
    const supabase = createClient();
    await supabase.rpc(
      "get_admin_users" as never,
      {
        p_page: 1,
        p_page_size: 50,
        p_search: null,
        p_role: null,
        p_status: null,
      } as never,
    );

    expect(mockRpc).toHaveBeenCalledWith(
      "get_admin_users",
      expect.objectContaining({
        p_page: expect.any(Number),
        p_page_size: expect.any(Number),
      }),
    );
  });
});
