// @vitest-environment node

import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@repo/types";

const { mockCookies } = vi.hoisted(() => ({ mockCookies: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: mockCookies }));
vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "anon-key-test",
  },
}));

import { createClient } from "@/lib/supabase/server";

function requestSignedInAs(userId: string) {
  const session = {
    access_token: `token-of-${userId}`,
    refresh_token: "refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: userId },
  };
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  mockCookies.mockResolvedValueOnce({
    getAll: () => [{ name: "sb-localhost-auth-token", value }],
    set: vi.fn(),
  });
}

async function accessToken(client: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await client.auth.getSession();
  return data.session?.access_token;
}

describe("createClient (server)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("never hands one request's session to the next request", async () => {
    requestSignedInAs("ana");
    const first = await createClient();
    requestSignedInAs("bruno");
    const second = await createClient();

    expect(await accessToken(first)).toBe("token-of-ana");
    expect(await accessToken(second)).toBe("token-of-bruno");
  });
});

it("knows the tables and functions of the database", () => {
  expectTypeOf<Awaited<ReturnType<typeof createClient>>>().toEqualTypeOf<
    SupabaseClient<Database>
  >();
});
