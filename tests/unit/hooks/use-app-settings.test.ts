/**
 * Unit tests for useAppSettings, usePublicAppSettings, useUpsertAppSetting hooks.
 * Verifies RPC names, params, query keys, and mutation behavior.
 * P1: admin settings management hooks.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    })),
    removeChannel: vi.fn(),
  })),
}));

vi.mock("@/lib/supabase/errors", () => ({
  toAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@/lib/observability", () => ({
  reportError: vi.fn(),
}));

// Silence realtime side-effect — not the focus of these tests
vi.mock("@/lib/hooks/use-realtime-app-settings", () => ({
  useRealtimeAppSettings: vi.fn(),
}));

import {
  useAppSettings,
  usePublicAppSettings,
  useUpsertAppSetting,
} from "@/lib/hooks/use-app-settings";
import { appSettingsKeys } from "@/lib/query-keys/app-settings";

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

const MOCK_SETTINGS = [
  { key: "site_name", value: "Blueprint", description: "Site display name" },
  { key: "maintenance_mode", value: false, description: null },
];

describe("useAppSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls get_app_settings RPC", async () => {
    mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });
    const { Wrapper } = makeWrapper();

    renderHook(() => useAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("get_app_settings");
  });

  it("uses appSettingsKeys.all as the query key", async () => {
    mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    renderHook(() => useAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    const cachedData = queryClient.getQueryData(appSettingsKeys.all);
    expect(cachedData).toBeDefined();
  });

  it("returns settings data on success", async () => {
    mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toEqual(MOCK_SETTINGS);
  });

  it("returns empty array when RPC returns null data", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    await waitFor(() => result.current.isSuccess);
    // null data is normalized to []
    expect(result.current.data).toEqual([]);
  });

  it("enters error state when RPC returns an error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "Forbidden" } });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAppSettings(), { wrapper: Wrapper });

    await waitFor(() => result.current.isError);
    expect(result.current.error).toBeDefined();
  });
});

describe("usePublicAppSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls get_public_app_settings RPC", async () => {
    mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });
    const { Wrapper } = makeWrapper();

    renderHook(() => usePublicAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith("get_public_app_settings");
  });

  it("uses appSettingsKeys.public as the query key", async () => {
    mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });
    const { Wrapper, queryClient } = makeWrapper();

    renderHook(() => usePublicAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    const cachedData = queryClient.getQueryData(appSettingsKeys.public);
    expect(cachedData).toBeDefined();
  });

  it("returns empty array when RPC returns null data", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => usePublicAppSettings(), { wrapper: Wrapper });

    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    await waitFor(() => result.current.isSuccess);
    expect(result.current.data).toEqual([]);
  });
});

describe("useUpsertAppSetting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls upsert_app_setting RPC with correct params", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertAppSetting(), { wrapper: Wrapper });

    await act(async () => {
      result.current.mutate({ key: "site_name", value: "NewName" });
    });

    await waitFor(() => result.current.isSuccess);

    expect(mockRpc).toHaveBeenCalledWith("upsert_app_setting", {
      p_key: "site_name",
      p_value: "NewName",
      p_description: null,
      p_value_type: "string",
      p_is_public: false,
    });
  });

  it("passes optional params when provided", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertAppSetting(), { wrapper: Wrapper });

    await act(async () => {
      result.current.mutate({
        key: "feature_flag",
        value: true,
        description: "Enable new feature",
        valueType: "boolean",
        isPublic: true,
      });
    });

    await waitFor(() => result.current.isSuccess);

    expect(mockRpc).toHaveBeenCalledWith("upsert_app_setting", {
      p_key: "feature_flag",
      p_value: true,
      p_description: "Enable new feature",
      p_value_type: "boolean",
      p_is_public: true,
    });
  });

  it("enters error state when RPC returns an error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "Permission denied" } });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertAppSetting(), { wrapper: Wrapper });

    await act(async () => {
      result.current.mutate({ key: "site_name", value: "Test" });
    });

    await waitFor(() => result.current.isError);
    expect(result.current.error).toBeDefined();
  });
});
