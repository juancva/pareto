import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

vi.spyOn(console, "error").mockImplementation(() => {});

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
}));

vi.mock("@repo/db/storage", () => ({
  getPublicStorageUrl: vi.fn(
    (_client: unknown, _bucket: string, path: string) => `mock://avatars/${path}`,
  ),
  STORAGE_BUCKETS: { AVATARS: "avatars" },
}));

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
  avatar_url: "user-abc/maria.webp",
  timezone: "America/Bogota",
  theme_preference: "dark" as const,
  app_role: "standard" as const,
  is_active: true,
  deactivated_at: null,
  created_at: "2025-01-15T10:00:00Z",
  updated_at: "2025-03-01T12:00:00Z",
  org_role: "member" as const,
};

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
      if (d == null) throw new Error("still loading");
      expect(d.id).toBe("user-abc");
      expect(d.organizationId).toBe("org-xyz");
      expect(d.organizationName).toBe("Acme Corp");
      expect(d.firstName).toBe("Maria");
      expect(d.lastName).toBe("Garcia");
      expect(d.appRole).toBe("standard");
      expect(d.isActive).toBe(true);
      expect(d.orgRole).toBe("member");
    });
  });

  it("maps all scalar fields correctly including dates and optional nulls", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => {
      if (result.current.data == null) throw new Error("still loading");
      const d = result.current.data;
      expect(d.avatarUrl).toBe("mock://avatars/user-abc/maria.webp");
      expect(d.timezone).toBe("America/Bogota");
      expect(d.deactivatedAt).toBeNull();
      expect(d.createdAt).toBe("2025-01-15T10:00:00Z");
      expect(d.updatedAt).toBe("2025-03-01T12:00:00Z");
    });
  });

  it("returns null when RPC returns null data with no error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data ?? null).toBeNull();
  });

  it("throws toAppError when RPC returns an error", async () => {
    const dbErr = { code: "42501", message: "permission denied", details: "", hint: "" };
    mockRpc.mockResolvedValue({ data: null, error: dbErr });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("names only the fields of a malformed profile, never its personal data", async () => {
    const malformed = { ...VALID_PROFILE_RAW, email: "maria@example.com", app_role: "unknown" };
    mockRpc.mockResolvedValue({ data: malformed, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toContain("Unexpected reply from get_my_profile");
    expect(result.current.error?.message).toContain("app_role invalid_value");
    expect(result.current.error?.message).not.toContain("maria@example.com");
  });

  it("falls back to light for an unknown theme, which must not lock anyone out", async () => {
    mockRpc.mockResolvedValue({
      data: { ...VALID_PROFILE_RAW, theme_preference: "sepia" },
      error: null,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.data?.themePreference).toBe("light"));
  });

  it("caches data under profileKeys.mine() query key", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    const { result } = renderHook(() => useProfile(), { wrapper: Wrapper });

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

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("invalidates profileKeys.mine() on successful mutation", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper, queryClient } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ firstName: "Ana" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: profileKeys.mine() }),
    );
  });
});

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

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("invalidates profileKeys.mine() on successful mutation", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper, queryClient } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateOrganizationName(), { wrapper: Wrapper });
    result.current.mutate("Verified Corp");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: profileKeys.mine() }),
    );
  });
});
