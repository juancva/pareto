// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockReadLegalPage, mockLogError } = vi.hoisted(() => ({
  mockReadLegalPage: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: () => {
    throw new Error("The cached page can be old");
  },
  readLegalPage: mockReadLegalPage,
}));
vi.mock("@/lib/logging", () => ({ logError: mockLogError }));

import { checkShownTerms } from "@/lib/auth/check-shown-terms";

const publish = (versions: { terms?: number; privacy?: number }) =>
  mockReadLegalPage.mockImplementation(async (slug: "terms" | "privacy") => {
    const version = versions[slug];
    return version === undefined ? null : { version };
  });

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

  it("refuses and reports when the published versions cannot be read", async () => {
    mockReadLegalPage.mockRejectedValue(new Error("database is down"));
    expect(await checkShownTerms("3,2")).toEqual({
      data: null,
      error: expect.objectContaining({ code: "unexpected" }),
    });
    expect(mockLogError).toHaveBeenCalledOnce();
  });
});
