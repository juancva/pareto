// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, lastVisited, settings } = vi.hoisted(() => ({
  rpc: vi.fn(),
  settings: { publicIdOutput: "prefixed_uuid" },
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
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => settings,
}));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUser: vi.fn() }));
vi.mock("@/lib/errors/fail-page", () => ({ failPage: () => new Error("shown as a failure") }));

import PortalPage from "@/app/(app)/portal/page";

const ID = "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";

describe("landing on /portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastVisited.value = undefined;
    settings.publicIdOutput = "prefixed_uuid";
    rpc.mockImplementation(async (name: string) => ({
      data:
        name === "get_my_organizations"
          ? [
              {
                id: ID,
                public_id: "org_7YWHMfk9JZe1LMQ5",
                name: "Acme",
                updated_at: "2026-01-01T00:00:00Z",
                org_role: "owner",
              },
            ]
          : ID,
      error: null,
    }));
  });

  it("opens the organization the database chose", async () => {
    lastVisited.value = ID;
    await expect(PortalPage()).rejects.toThrow(`redirect to /portal/o/org_${ID}`);
    expect(rpc).toHaveBeenCalledWith("open_my_organization", { p_last_visited: ID });
  });

  it.each([
    ["uuid", ID],
    ["compact", "org_7YWHMfk9JZe1LMQ5"],
  ])("writes the address as %s when the operator chose it", async (output, shown) => {
    settings.publicIdOutput = output;
    await expect(PortalPage()).rejects.toThrow(`redirect to /portal/o/${shown}`);
  });

  it("still opens it, by its UUID, when the list could not be read", async () => {
    settings.publicIdOutput = "compact";
    rpc.mockImplementation(async (name: string) =>
      name === "get_my_organizations"
        ? { data: null, error: { message: "down" } }
        : { data: ID, error: null },
    );
    await expect(PortalPage()).rejects.toThrow(`redirect to /portal/o/${ID}`);
  });

  it.each([undefined, "not-an-id", ""])(
    "asks without a last visited one when the cookie holds %j, which the person can edit",
    async (value) => {
      lastVisited.value = value;
      await expect(PortalPage()).rejects.toThrow(`redirect to /portal/o/org_${ID}`);
      expect(rpc).toHaveBeenCalledWith("open_my_organization", {
        p_last_visited: undefined,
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
