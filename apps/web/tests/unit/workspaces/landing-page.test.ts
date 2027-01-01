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
    get: (name: string) => (name === "last_workspace" ? lastVisited : undefined),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUser: vi.fn() }));
vi.mock("@/lib/errors/fail-page", () => ({ failPage: () => new Error("shown as a failure") }));

import PortalPage from "@/app/(app)/portal/page";
import { NoWorkspace } from "@/components/workspaces/no-workspace";

const PUBLIC_ID = "ws_7YWHMfk9JZe1LMQ5";

describe("landing on /portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastVisited.value = undefined;
    rpc.mockResolvedValue({ data: PUBLIC_ID, error: null });
  });

  it("opens the workspace the database chose, whatever the cookie holds", async () => {
    lastVisited.value = "not-an-id";
    await expect(PortalPage()).rejects.toThrow(`redirect to /portal/w/${PUBLIC_ID}`);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("open_my_workspace", {
      p_last_visited: "not-an-id",
    });
  });

  it("stays on the page for a person who belongs to none", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect((await PortalPage()).type).toBe(NoWorkspace);
  });

  it("shows a failure instead of the page for people who belong to none", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    await expect(PortalPage()).rejects.toThrow("shown as a failure");
  });
});
