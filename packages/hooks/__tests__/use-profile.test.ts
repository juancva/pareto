/**
 * Unit tests for useProfile, useUpdateProfile, useUpdateOrganizationName
 * from @blueprint/hooks.
 * P1 — profile hooks are on the critical path for every authenticated page.
 *
 * @blueprint/db and @blueprint/db/errors are mocked; no real Supabase connection needed.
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

vi.mock("@blueprint/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
  })),
}));

vi.mock("@blueprint/db/errors", () => ({
  toAppError: mockToAppError,
  FALLBACK_MESSAGE: "Something went wrong. Please try again.",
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
  onboarding_completed_at: null,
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
      expect(d.onboardingCompletedAt).toBeNull();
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
    expect(mockConsoleError).toHaveBeenCalledWith(
      expect.stringContaining("[blueprint/hooks]"),
      expect.objectContaining({ data: malformed }),
    );
  });

  it("caches data under profileKeys.mine() query key", async () => {
    mockRpc.mockResolvedValue({ data: VALID_PROFILE_RAW, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    renderHook(() => useProfile(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    const cached = queryClient.getQueryData(profileKeys.mine());
    expect(cached).toBeDefined();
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

  it("sets p_clear_first_name=true and p_first_name=null when firstName=null", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ firstName: null });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({
        p_first_name: null,
        p_clear_first_name: true,
      }),
    );
  });

  it("sends null + p_clear_*=false for undefined fields (keep-existing semantics)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    result.current.mutate({ timezone: "UTC" });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({
        p_first_name: null,
        p_clear_first_name: false,
        p_timezone: "UTC",
        p_clear_timezone: false,
      }),
    );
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

  it("calls console.error on mutation error", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "denied", details: "", hint: "" },
    });
    const { Wrapper } = makeWrapper();
    mockConsoleError.mockClear();

    const { result } = renderHook(() => useUpdateOrganizationName(), { wrapper: Wrapper });
    result.current.mutate("Error Corp");

    await waitFor(() => result.current.isError);
    expect(mockConsoleError).toHaveBeenCalled();
  });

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
