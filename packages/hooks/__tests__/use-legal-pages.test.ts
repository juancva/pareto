/**
 * Unit tests for useUpsertLegalPage from @blueprint/hooks.
 * P1 — legal page upsert is on the admin write path; concurrency check is
 * the contract that protects against silent overwrites between admins (C5).
 *
 * @blueprint/db and @blueprint/db/errors are mocked; no real Supabase needed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@blueprint/db", () => ({
  createClient: vi.fn(() => ({ rpc: mockRpc })),
}));

vi.mock("@blueprint/db/errors", () => ({
  toAppError: mockToAppError,
  FALLBACK_MESSAGE: "Something went wrong. Please try again.",
}));

// Silence realtime side-effect — not the focus of these tests
vi.mock("../src/use-realtime-legal-pages", () => ({
  useRealtimeLegalPages: vi.fn(),
}));

import { useUpsertLegalPage, LegalPageConflictError } from "../src/use-legal-pages";

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper };
}

describe("useUpsertLegalPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("forwards p_expected_updated_at to the RPC when provided", async () => {
    mockRpc.mockResolvedValue({
      data: {
        slug: "terms",
        title: "Terms of Service",
        content_html: "<p>v2</p>",
        is_published: true,
        published_at: "2026-05-02T03:00:00Z",
        updated_at: "2026-05-02T03:00:00Z",
        updated_by: "user-1",
        updated_by_name: "Admin A",
      },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertLegalPage(), { wrapper: Wrapper });
    result.current.mutate({
      slug: "terms",
      title: "Terms of Service",
      contentHtml: "<p>v2</p>",
      isPublished: true,
      expectedUpdatedAt: "2026-05-02T02:00:00Z",
    });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("upsert_legal_page", {
      p_slug: "terms",
      p_title: "Terms of Service",
      p_content_html: "<p>v2</p>",
      p_is_published: true,
      p_expected_updated_at: "2026-05-02T02:00:00Z",
    });
  });

  it("sends p_expected_updated_at: null when omitted (backward compat)", async () => {
    mockRpc.mockResolvedValue({ data: { updated_at: "2026-05-02T03:00:00Z" }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertLegalPage(), { wrapper: Wrapper });
    result.current.mutate({
      slug: "privacy",
      title: "Privacy Policy",
      contentHtml: "<p>x</p>",
      isPublished: true,
    });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "upsert_legal_page",
      expect.objectContaining({ p_expected_updated_at: null }),
    );
  });

  it("throws LegalPageConflictError (code='conflict') when RPC returns 40001", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "40001", message: "concurrent_modification", details: "", hint: "" },
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertLegalPage(), { wrapper: Wrapper });
    result.current.mutate({
      slug: "terms",
      title: "Terms of Service",
      contentHtml: "<p>stale</p>",
      isPublished: true,
      expectedUpdatedAt: "2026-05-02T01:00:00Z",
    });

    await waitFor(() => result.current.isError);
    expect(result.current.error).toBeInstanceOf(LegalPageConflictError);
    expect((result.current.error as LegalPageConflictError).code).toBe("conflict");
    // Conflict path bypasses toAppError so the UI keeps the typed error.
    expect(mockToAppError).not.toHaveBeenCalled();
  });

  it("populates currentUpdatedAt from RPC error DETAIL payload", async () => {
    const liveTs = "2026-05-02T03:30:00Z";
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: "40001",
        message: "concurrent_modification",
        details: JSON.stringify({ current_updated_at: liveTs }),
        hint: "",
      },
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertLegalPage(), { wrapper: Wrapper });
    result.current.mutate({
      slug: "terms",
      title: "Terms of Service",
      contentHtml: "<p>stale</p>",
      isPublished: true,
      expectedUpdatedAt: "2026-05-02T01:00:00Z",
    });

    await waitFor(() => result.current.isError);
    const err = result.current.error as LegalPageConflictError;
    expect(err).toBeInstanceOf(LegalPageConflictError);
    expect(err.currentUpdatedAt).toBe(liveTs);
  });

  it("does NOT classify 40001 without 'concurrent_modification' message as conflict", async () => {
    // Real serialization_failure from another RPC under SERIALIZABLE isolation
    // must fall through to toAppError so the wrapper does not mis-route it as
    // an optimistic-concurrency conflict.
    const dbErr = {
      code: "40001",
      message: "could not serialize access due to concurrent update",
      details: "",
      hint: "",
    };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertLegalPage(), { wrapper: Wrapper });
    result.current.mutate({
      slug: "terms",
      title: "Terms of Service",
      contentHtml: "<p>x</p>",
      isPublished: true,
    });

    await waitFor(() => result.current.isError);
    expect(result.current.error).not.toBeInstanceOf(LegalPageConflictError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("delegates non-40001 errors to toAppError", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertLegalPage(), { wrapper: Wrapper });
    result.current.mutate({
      slug: "terms",
      title: "Terms of Service",
      contentHtml: "<p>x</p>",
      isPublished: true,
    });

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });
});
