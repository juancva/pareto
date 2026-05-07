/**
 * Unit tests for useAppSettings, usePublicAppSettings, useUpsertAppSetting hooks.
 * Verifies RPC names, params, query keys, and mutation behavior.
 * P1: admin settings management hooks.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const { mockRpc, mockUpsertAction } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockUpsertAction: vi.fn(),
}));

vi.mock("@blueprint/db", () => ({
  createClient: vi.fn(() => ({
    rpc: mockRpc,
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    })),
    removeChannel: vi.fn(),
    auth: {
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
  })),
}));

vi.mock("@/lib/actions/app-settings", () => ({
  upsertAppSettingAction: mockUpsertAction,
}));

vi.mock("@blueprint/db/errors", () => ({
  toAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@/lib/observability", () => ({
  reportError: vi.fn(),
}));

// Silence realtime side-effect — not the focus of these tests
vi.mock("@blueprint/hooks", async (importOriginal) => {
  const original = await importOriginal<typeof import("@blueprint/hooks")>();
  return {
    ...original,
    useRealtimeChannel: vi.fn(),
  };
});

import {
  useAppSettings,
  usePublicAppSettings,
  useUpsertAppSetting,
} from "@/lib/hooks/use-app-settings";
import { appSettingsKeys } from "@blueprint/hooks";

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

  it("calls upsertAppSettingAction with correct params", async () => {
    mockUpsertAction.mockResolvedValue({ success: true });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertAppSetting(), { wrapper: Wrapper });

    await act(async () => {
      result.current.mutate({ key: "site_name", value: "NewName" });
    });

    await waitFor(() => result.current.isSuccess);

    expect(mockUpsertAction).toHaveBeenCalledWith({
      key: "site_name",
      value: "NewName",
    });
  });

  it("passes optional params when provided", async () => {
    mockUpsertAction.mockResolvedValue({ success: true });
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

    expect(mockUpsertAction).toHaveBeenCalledWith({
      key: "feature_flag",
      value: true,
      description: "Enable new feature",
      valueType: "boolean",
      isPublic: true,
    });
  });

  it("enters error state when action returns failure", async () => {
    mockUpsertAction.mockResolvedValue({ success: false, error: "Permission denied" });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpsertAppSetting(), { wrapper: Wrapper });

    await act(async () => {
      result.current.mutate({ key: "site_name", value: "Test" });
    });

    await waitFor(() => result.current.isError);
    expect(result.current.error).toBeDefined();
  });
});
