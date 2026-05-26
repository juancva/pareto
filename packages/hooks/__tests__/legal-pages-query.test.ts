/**
 * Unit tests for legalPagesQueryOptions factory and toLegalPage mapper.
 * P1 — legal pages are on the admin settings critical path.
 *
 * @pareto/db and @pareto/db/errors are mocked; no real Supabase connection needed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({ rpc: mockRpc })),
}));

vi.mock("@pareto/db/errors", () => ({
  toAppError: mockToAppError,
  FALLBACK_MESSAGE: "Something went wrong. Please try again.",
}));

import { legalPagesQueryOptions, toLegalPage, mapLegalPages } from "../src/queries/legal";
import type { LegalPageRaw } from "../src/queries/legal";
import { useQuery } from "@tanstack/react-query";

// Minimal mock ParetoClient that satisfies the RpcCaller narrowing inside the factory
function makeMockClient() {
  return { rpc: mockRpc } as unknown as Parameters<typeof legalPagesQueryOptions>[0];
}

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

const RAW_TERMS: LegalPageRaw = {
  slug: "terms",
  title: "Terms of Service",
  content_html: "<p>These are the terms.</p>",
  is_published: true,
  published_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-05-01T10:00:00Z",
  updated_by: "user-abc",
  updated_by_name: "Admin User",
};

const RAW_PRIVACY: LegalPageRaw = {
  slug: "privacy",
  title: "Privacy Policy",
  content_html: "<p>We respect your privacy.</p>",
  is_published: false,
  published_at: null,
  updated_at: "2026-04-01T10:00:00Z",
  updated_by: null,
  updated_by_name: null,
};

// ─── toLegalPage mapper ───────────────────────────────────────────────────────

describe("toLegalPage", () => {
  it("maps all snake_case fields to camelCase DTO", () => {
    const page = toLegalPage(RAW_TERMS);
    expect(page.slug).toBe("terms");
    expect(page.title).toBe("Terms of Service");
    expect(page.contentHtml).toBe("<p>These are the terms.</p>");
    expect(page.isPublished).toBe(true);
    expect(page.publishedAt).toBe("2026-01-01T00:00:00Z");
    expect(page.updatedAt).toBe("2026-05-01T10:00:00Z");
    expect(page.updatedBy).toBe("user-abc");
    expect(page.updatedByName).toBe("Admin User");
  });

  it("handles null nullable fields correctly", () => {
    const page = toLegalPage(RAW_PRIVACY);
    expect(page.isPublished).toBe(false);
    expect(page.publishedAt).toBeNull();
    expect(page.updatedBy).toBeNull();
    expect(page.updatedByName).toBeNull();
  });
});

// ─── mapLegalPages ────────────────────────────────────────────────────────────

describe("mapLegalPages", () => {
  it("maps an array of raw pages to DTOs", () => {
    const pages = mapLegalPages([RAW_TERMS, RAW_PRIVACY]);
    expect(pages).toHaveLength(2);
    expect(pages[0]!.slug).toBe("terms");
    expect(pages[1]!.slug).toBe("privacy");
  });

  it("returns empty array for empty input", () => {
    expect(mapLegalPages([])).toEqual([]);
  });
});

// ─── legalPagesQueryOptions factory ──────────────────────────────────────────

describe("legalPagesQueryOptions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uses legalKeys.all as queryKey", () => {
    const opts = legalPagesQueryOptions(makeMockClient());
    expect(opts.queryKey).toEqual(["legal"]);
  });

  it("calls get_all_legal_pages RPC and maps response", async () => {
    mockRpc.mockResolvedValue({ data: [RAW_TERMS], error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(
      () => useQuery(legalPagesQueryOptions(makeMockClient())),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledWith("get_all_legal_pages");
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data![0]!.contentHtml).toBe("<p>These are the terms.</p>");
  });

  it("returns empty array when RPC returns null data", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(
      () => useQuery(legalPagesQueryOptions(makeMockClient())),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(
      () => useQuery(legalPagesQueryOptions(makeMockClient())),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("maps multiple pages from RPC response", async () => {
    mockRpc.mockResolvedValue({ data: [RAW_TERMS, RAW_PRIVACY], error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(
      () => useQuery(legalPagesQueryOptions(makeMockClient())),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(2);
    expect(result.current.data![0]!.isPublished).toBe(true);
    expect(result.current.data![1]!.isPublished).toBe(false);
  });
});
