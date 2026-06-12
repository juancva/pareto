/**
 * Unit tests for the loadMyProfile core (P0 - auth domain).
 * The interface is the test surface: adapters (guards, action-guards,
 * redirect-by-role) keep only their own error-mode tests.
 */

import { describe, it, expect, vi } from "vitest";

import { loadMyProfile } from "@/lib/auth/load-my-profile";
import type { UserProfile } from "@repo/types/auth";

const ACTIVE_PROFILE: UserProfile = {
  id: "user-123",
  organization_id: null,
  organization_name: null,
  email: "carlos.mendez@example.com",
  first_name: "Carlos",
  last_name: "Mendez",
  avatar_url: null,
  timezone: "America/Bogota",
  theme_preference: "system",
  app_role: "standard",
  is_active: true,
  deactivated_at: null,
  created_at: "2025-03-01T08:00:00Z",
  updated_at: "2025-03-01T08:00:00Z",
  org_role: "member",
};

function makeClient(rpcResult: unknown) {
  return { rpc: vi.fn().mockResolvedValue(rpcResult) } as never;
}

describe("loadMyProfile", () => {
  it("returns ok + profile when the RPC succeeds", async () => {
    const client = makeClient({ data: ACTIVE_PROFILE, error: null });

    const result = await loadMyProfile(client);

    expect(result).toEqual({ ok: true, profile: ACTIVE_PROFILE });
  });

  it("returns rpc_failed with message + code when the RPC errors", async () => {
    const client = makeClient({
      data: null,
      error: { message: "Not authenticated", code: "28000" },
    });

    const result = await loadMyProfile(client);

    expect(result).toEqual({
      ok: false,
      reason: "rpc_failed",
      detail: { message: "Not authenticated", code: "28000" },
    });
  });

  it("returns no_profile when the RPC succeeds with null data", async () => {
    const client = makeClient({ data: null, error: null });

    const result = await loadMyProfile(client);

    expect(result).toMatchObject({ ok: false, reason: "no_profile" });
  });

  it("returns rpc_failed when the RPC throws (never throws itself)", async () => {
    const client = { rpc: vi.fn().mockRejectedValue(new Error("Network failure")) } as never;

    const result = await loadMyProfile(client);

    expect(result).toEqual({
      ok: false,
      reason: "rpc_failed",
      detail: { message: "Network failure" },
    });
  });
});
