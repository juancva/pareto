// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, lastVisited } = vi.hoisted(() => ({
  rpc: vi.fn(),
  lastVisited: { value: undefined as string | undefined },
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "last_organization" ? lastVisited : undefined),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUser: vi.fn() }));
vi.mock("@/lib/errors/fail-page", () => ({ failPage: () => new Error("shown as a failure") }));

import PortalPage from "@/app/(app)/portal/page";

const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";

describe("landing on /portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastVisited.value = undefined;
    rpc.mockResolvedValue({ data: PUBLIC_ID, error: null });
  });

  it.each([PUBLIC_ID, "not-an-id", undefined])(
    "opens the organization the database chose, whatever the cookie holds: %s",
    async (value) => {
      lastVisited.value = value;
      await expect(PortalPage()).rejects.toThrow(`redirect to /portal/o/${PUBLIC_ID}`);
      expect(rpc).toHaveBeenCalledExactlyOnceWith("open_my_organization", {
        p_last_visited: value,
      });
    },
  );

  it("stays on the page for a person who belongs to none", async () => {
    rpc.mockImplementation(async (name: string) => ({
      data: name === "get_my_organizations" ? [] : null,
      error: null,
    }));
    const page = await PortalPage();
    expect(page.props.state.queries[0]?.state.data).toEqual([]);
  });

  it("shows a failure instead of the page for people who belong to none", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    await expect(PortalPage()).rejects.toThrow("shown as a failure");
  });
});
