// @vitest-environment node

import { describe, it, expect, vi } from "vitest";

import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { RAW_PROFILE } from "../../utils/raw-profile";

function makeClient(rpcResult: unknown) {
  return { rpc: vi.fn().mockResolvedValue(rpcResult) } as never;
}

describe("loadMyProfile", () => {
  it("returns ok + profile when the RPC succeeds", async () => {
    const client = makeClient({ data: RAW_PROFILE, error: null });

    const result = await loadMyProfile(client);

    expect(result).toEqual({ ok: true, profile: RAW_PROFILE });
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

  it.each([
    ["an unknown role", { app_role: "root" }],
    ["no active flag", { is_active: undefined }],
    ["no version", { updated_at: undefined }],
  ])("refuses a profile with %s", async (_case, wrong) => {
    const client = makeClient({ data: { ...RAW_PROFILE, ...wrong }, error: null });

    const result = await loadMyProfile(client);

    expect(result).toMatchObject({ ok: false, reason: "rpc_failed" });
    expect(JSON.stringify(result)).toContain("Unexpected reply from get_my_profile");
    expect(JSON.stringify(result)).not.toContain(RAW_PROFILE.email);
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
