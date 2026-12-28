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

import { useProfile, useUpdateProfile, useUpdateTheme } from "../src/index";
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
      expect(d.firstName).toBe("Maria");
      expect(d.lastName).toBe("Garcia");
      expect(d.appRole).toBe("standard");
      expect(d.isActive).toBe(true);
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
});

describe("useUpdateProfile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls update_my_profile RPC with correct params on success path", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ expectedUpdatedAt: "version-1", firstName: "Ana", lastName: "Lopez" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({
        p_first_name: "Ana",
        p_last_name: "Lopez",
        p_expected_updated_at: "version-1",
      }),
    );
  });

  it("leaves unchanged-field params unset when only timezone is sent (keep-existing semantics)", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ expectedUpdatedAt: "version-1", timezone: "UTC" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    const [, params] = mockRpc.mock.calls[0]!;
    expect(params).toMatchObject({
      p_timezone: "UTC",
      p_clear_timezone: false,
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
    result.current.mutate({ expectedUpdatedAt: "version-1", firstName: "Bad" });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToAppError).toHaveBeenCalledWith(dbErr);
  });

  it("invalidates profileKeys.mine() on successful mutation", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper, queryClient } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ expectedUpdatedAt: "version-1", firstName: "Ana" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: profileKeys.mine() }),
    );
  });
});

it("changes the theme on the version the server has now, not the one in the cache", async () => {
  vi.clearAllMocks();
  let version = "version-1";
  mockRpc.mockImplementation((name: string) => {
    if (name === "update_my_profile") version = `after ${version}`;
    return Promise.resolve({ data: { ...VALID_PROFILE_RAW, updated_at: version }, error: null });
  });
  const { Wrapper } = makeWrapper();
  const { result } = renderHook(() => ({ profile: useProfile(), theme: useUpdateTheme() }), {
    wrapper: Wrapper,
  });
  await waitFor(() => expect(result.current.profile.isSuccess).toBe(true));

  version = "version-2";
  result.current.theme.mutate("dark");
  result.current.theme.mutate("light");

  const saves = () => mockRpc.mock.calls.filter(([name]) => name === "update_my_profile");
  await waitFor(() => expect(saves()).toHaveLength(2));
  expect(saves().map(([, args]) => [args.p_theme_preference, args.p_expected_updated_at])).toEqual([
    ["dark", "version-2"],
    ["light", "after version-2"],
  ]);
});
