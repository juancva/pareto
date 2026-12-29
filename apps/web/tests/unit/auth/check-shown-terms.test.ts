// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRpc, mockLogError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("next/cache", () => ({
  unstable_cache: () => () => {
    throw new Error("The cached page can be old");
  },
}));
vi.mock("@/lib/supabase/anon", () => ({ createAnonServerClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: mockLogError }));

import { checkShownTerms } from "@/lib/auth/server-actions";

type Slug = "terms" | "privacy";

const reply = (slug: Slug, version: number | undefined) => ({
  data:
    version === undefined
      ? null
      : { slug, title: slug, content_html: "<p>Text</p>", updated_at: "2026-05-01", version },
  error: null,
});

const publish = (versions: { [slug in Slug]?: number }) =>
  mockRpc.mockImplementation(async (_name: string, { p_slug }: { p_slug: Slug }) =>
    reply(p_slug, versions[p_slug]),
  );

describe("checkShownTerms", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["the versions published now", { terms: 3, privacy: 2 }, "3,2"],
    ["no terms while none are published", {}, null],
    ["no terms while only one page is published", { terms: 3 }, null],
  ])("accepts %s", async (_case, published, shown) => {
    publish(published);
    expect(await checkShownTerms(shown)).toEqual({ data: null, error: null });
  });

  it.each([
    ["an older version", { terms: 4, privacy: 2 }, "3,2"],
    ["no terms after they were published", { terms: 3, privacy: 2 }, null],
    ["terms that were unpublished", {}, "3,2"],
    ["a value that is not a version", { terms: 3, privacy: 2 }, { terms: 3 }],
    ["a value that is not text while none are published", {}, { terms: 3 }],
  ])("refuses %s", async (_case, published, shown) => {
    publish(published);
    expect(await checkShownTerms(shown)).toEqual({ data: null, error: { code: "terms_changed" } });
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("refuses and reports once, with one reference, when one page cannot be read", async () => {
    mockRpc.mockImplementation(async (_name: string, { p_slug }: { p_slug: Slug }) =>
      p_slug === "terms"
        ? { data: null, error: { code: "XX000", message: "raw text" } }
        : reply(p_slug, 2),
    );
    const { error } = await checkShownTerms("3,2");
    expect(error).toEqual({ code: "unexpected", reference: expect.any(String) });
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "action.auth.check_shown_terms",
      "raw text",
      expect.objectContaining({ reference: error?.reference }),
      { alert: true },
    );
  });
});
