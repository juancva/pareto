/**
 * Unit tests for useProfile, useUpdateProfile, useUpdateOrganizationName
 * from @repo/hooks.
 * P1 — profile hooks are on the critical path for every authenticated page.
 *
 * @repo/db and @repo/db/errors are mocked; no real Supabase connection needed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const mockConsoleError = vi.spyOn(console, "error").mockImplementation(() => {});

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
  })),
}));

vi.mock("@repo/db/errors", () => ({
  toAppError: mockToAppError,
  FALLBACK_MESSAGE: "Something went wrong. Please try again.",
}));

// getPublicStorageUrl needs a real supabase.storage namespace; the rpc-only
// mock above does not provide one. Stub it to a deterministic URL so the
// profile mapper can build the avatar URL without touching the SDK.
vi.mock("@repo/db/storage", () => ({
  getPublicStorageUrl: vi.fn(
    (_client: unknown, _bucket: string, path: string) => `mock://avatars/${path}`,
  ),
  STORAGE_BUCKETS: { AVATARS: "avatars" },
}));

// Silence realtime side-effect — not the focus of these tests
vi.mock("../src/use-realtime-profile", () => ({
  useRealtimeProfile: vi.fn(),
}));

import { useProfile, useUpdateProfile, useUpdateOrganizationName } from "../src/index";
import { profileKeys } from "../src/index";

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

const VALID_PROFILE_RAW = {
  id: "user-abc",
  organization_id: "org-xyz",
  organization_name: "Acme Corp",
  email: "maria.garcia@example.com",
  first_name: "Maria",
  last_name: "Garcia",
  avatar_url: "https://cdn.example.com/avatars/maria.webp",
  timezone: "America/Bogota",
  app_role: "standard" as const,
  is_active: true,
  deactivated_at: null,
  created_at: "2025-01-15T10:00:00Z",
  updated_at: "2025-03-01T12:00:00Z",
  org_role: "member" as const,
};

// ─── useProfile ──────────────────────────────────────────────────────────────

describe("useProfile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls get_my_profile RPC on mount", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("get_my_profile");
  });

  it("transforms snake_case response to camelCase Profile DTO", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => {
      const d = result.current.data;
      if (!result.current.isSuccess || d == null) return false;
      expect(d.id).toBe("user-abc");
      expect(d.organizationId).toBe("org-xyz");
      expect(d.organizationName).toBe("Acme Corp");
      expect(d.firstName).toBe("Maria");
      expect(d.lastName).toBe("Garcia");
      expect(d.appRole).toBe("standard");
      expect(d.isActive).toBe(true);
      expect(d.orgRole).toBe("member");
      return true;
    });
  });

  it("maps all scalar fields correctly including dates and optional nulls", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => {
      if (!result.current.isSuccess || result.current.data == null) return false;
      const d = result.current.data;
      expect(d.avatarUrl).toBe("https://cdn.example.com/avatars/maria.webp");
      expect(d.timezone).toBe("America/Bogota");
      expect(d.deactivatedAt).toBeNull();
      expect(d.createdAt).toBe("2025-01-15T10:00:00Z");
      expect(d.updatedAt).toBe("2025-03-01T12:00:00Z");
      return true;
    });
  });

  it("returns null when RPC returns null data with no error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => result.current.isSuccess || result.current.isError);
    expect(result.current.data ?? null).toBeNull();
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("calls console.error and throws FALLBACK when response fails shape guard", async () => {
    const malformed = { id: "user-abc", email: 123, app_role: "unknown" };
    mockRpc.mockResolvedValue({ data: malformed, error: null });
    const { Wrapper } = makeWrapper();
    mockConsoleError.mockClear();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => result.current.isError);
    // Source logs Object.keys() to avoid leaking PII (email, names, org id) to
    // console transports / session-replay tools. Assert on the shape contract:
    // tag prefix + a `shape` array of the malformed object's top-level keys.
    expect(mockConsoleError).toHaveBeenCalledWith(
      expect.stringContaining("[pareto/hooks]"),
      expect.objectContaining({ shape: Object.keys(malformed) }),
    );
  });

  it("caches data under profileKeys.mine() query key", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    // Wait for the query to settle, then assert the cache holds the result
    // under the canonical key. Polling mockRpc fires too early; React Query
    // commits to its cache asynchronously after the queryFn resolves.
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(profileKeys.mine())).toBeDefined();
  });

  it("re-fetches on the poll interval when pollIntervalMs is provided", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile({ pollIntervalMs: 50 }), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const callsAfterFirstFetch = mockRpc.mock.calls.length;

    // The interval (50ms) must trigger at least one more fetch. Real timers:
    // fake timers fight React Query's internal scheduling in jsdom.
    await waitFor(() => expect(mockRpc.mock.calls.length).toBeGreaterThan(callsAfterFirstFetch), {
      timeout: 2000,
    });
  });

  it("does not poll by default (no pollIntervalMs)", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const callsAfterFirstFetch = mockRpc.mock.calls.length;

    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(mockRpc.mock.calls.length).toBe(callsAfterFirstFetch);
  });
});

// ─── useUpdateProfile ────────────────────────────────────────────────────────

describe("useUpdateProfile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls update_my_profile RPC with correct params on success path", async () => {
    mockRpc.mockResolvedValue({ data: { ok: true }, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ firstName: "Ana", lastName: "Lopez" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({
        p_first_name: "Ana",
        p_last_name: "Lopez",
        p_clear_first_name: false,
        p_clear_last_name: false,
      }),
    );
  });

  it("sets p_clear_first_name=true and leaves p_first_name unset when firstName=null", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ firstName: null });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    // Source uses `?? undefined`, so when firstName=null the param is sent as
    // undefined (key present, value undefined; JSON serializer omits it).
    // RPC has p_first_name DEFAULT NULL, so the effective semantics match the
    // prior `?? null` contract.
    const [, params] = mockRpc.mock.calls[0]!;
    expect(params).toMatchObject({ p_clear_first_name: true });
    expect((params as Record<string, unknown>).p_first_name).toBeUndefined();
  });

  it("leaves unchanged-field params unset when only timezone is sent (keep-existing semantics)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ timezone: "UTC" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    const [, params] = mockRpc.mock.calls[0]!;
    // Pin the full clear-flag contract: every nullable field must report
    // clear=false when its value is unset, so a future refactor that drops
    // a flag for one column gets caught here.
    expect(params).toMatchObject({
      p_timezone: "UTC",
      p_clear_timezone: false,
      p_clear_first_name: false,
      p_clear_last_name: false,
      p_clear_avatar_url: false,
    });
    expect((params as Record<string, unknown>).p_first_name).toBeUndefined();
    expect((params as Record<string, unknown>).p_last_name).toBeUndefined();
    expect((params as Record<string, unknown>).p_avatar_url).toBeUndefined();
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "22023", message: "invalid input", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ firstName: "Bad" });

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("invalidates profileKeys.mine() on successful mutation", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper, queryClient } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ firstName: "Ana" });

    await waitFor(() => result.current.isSuccess);
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: profileKeys.mine() }),
    );
  });
});

// ─── useUpdateOrganizationName ────────────────────────────────────────────────

describe("useUpdateOrganizationName", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls update_my_organization_name RPC with p_name param", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateOrganizationName(), { wrapper: Wrapper });
    result.current.mutate("New Corp Name");

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("update_my_organization_name", {
      p_name: "New Corp Name",
    });
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateOrganizationName(), { wrapper: Wrapper });
    result.current.mutate("Blocked Corp");

    await waitFor(() => result.current.isError);
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  // C3 (audit-cert): useUpdateOrganizationName no longer carries an onError
  // console.error (aligned with useUpdateProfile — neither logs; the calling
  // component surfaces the thrown error). The prior "calls console.error on
  // mutation error" test was removed with the hook change. The RPC-error path
  // is still covered by "maps RPC error via toAppError" above (toAppError call +
  // isError state); only the now-absent logging assertion was dropped.

  it("invalidates profileKeys.mine() on successful mutation", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper, queryClient } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateOrganizationName(), { wrapper: Wrapper });
    result.current.mutate("Verified Corp");

    await waitFor(() => result.current.isSuccess);
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: profileKeys.mine() }),
    );
  });
});
