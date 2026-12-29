// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { cachedReads, mockRpc, mockConnection } = vi.hoisted(() => ({
  cachedReads: vi.fn(),
  mockRpc: vi.fn(),
  mockConnection: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock("next/cache", () => ({
  unstable_cache: (read: (slug: string) => unknown) => (slug: string) => {
    cachedReads(slug);
    return read(slug);
  },
}));
vi.mock("next/server", () => ({ connection: mockConnection }));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/anon", () => ({ createAnonServerClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));

import { logError } from "@/lib/logging";
import { getLegalPage, readLegalPage } from "@/lib/legal/get-legal-page";

const DATABASE_DOWN = { data: null, error: { code: "PGRST002", message: "raw text" } };

beforeEach(() => {
  mockRpc.mockReset();
  mockConnection.mockReset();
  cachedReads.mockClear();
  vi.mocked(logError).mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("getLegalPage", () => {
  it("says nothing is published only when the database answered so", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    expect(await getLegalPage("terms")).toBeNull();
  });

  it("returns only what the database publishes", async () => {
    const published = {
      slug: "terms",
      title: "Terms",
      content_html: "<p>Text</p>",
      updated_at: "2026-05-01T10:00:00Z",
      version: 3,
    };
    mockRpc.mockResolvedValue({ data: published, error: null });
    expect(await getLegalPage("terms")).toStrictEqual({
      slug: "terms",
      title: "Terms",
      contentHtml: "<p>Text</p>",
      updatedAt: "2026-05-01T10:00:00Z",
      version: 3,
    });
  });

  it("fails instead of publishing a page that does not say its version", async () => {
    const withoutVersion = {
      slug: "terms",
      title: "Terms",
      content_html: "<p>Text</p>",
      updated_at: "2026-05-01T10:00:00Z",
    };
    mockRpc.mockResolvedValue({ data: withoutVersion, error: null });
    await expect(getLegalPage("terms")).rejects.toMatchObject({ code: "unexpected" });
  });

  it("reads the page again, past the cache, to check what a person accepted", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    expect(await readLegalPage("terms")).toBeNull();
    expect(cachedReads).not.toHaveBeenCalled();
  });

  it("fails instead of publishing a page without its text", async () => {
    mockRpc.mockResolvedValue({ data: { slug: "terms", title: "Terms" }, error: null });
    await expect(getLegalPage("terms")).rejects.toMatchObject({ code: "unexpected" });
    expect(logError).toHaveBeenCalledOnce();
  });

  it("throws a failure, which no cache keeps, and logs it once", async () => {
    mockRpc.mockResolvedValue(DATABASE_DOWN);
    await expect(getLegalPage("terms")).rejects.toMatchObject({
      code: "unavailable",
      digest: "unavailable",
    });
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      "legal.get_legal_page",
      "raw text",
      expect.objectContaining({ providerCode: "PGRST002" }),
      { alert: true },
    );
    expect(mockConnection).not.toHaveBeenCalled();
  });

  it("leaves the page for the first visit when a build has no database", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const renderOnRequest = new Error("render this page on request");
    mockConnection.mockRejectedValue(renderOnRequest);
    mockRpc.mockResolvedValue(DATABASE_DOWN);
    await expect(getLegalPage("terms")).rejects.toBe(renderOnRequest);
  });
});
