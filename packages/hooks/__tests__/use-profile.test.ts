import { createElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));

import { useProfile, useUpdateProfile, useUpdateTheme } from "../src/index";

const RAW_PROFILE = {
  id: "user-abc",
  email: "maria.garcia@example.test",
  first_name: "Maria",
  last_name: "Garcia",
  avatar_url: null,
  theme_preference: "dark",
  app_role: "standard",
  is_active: true,
  deactivated_at: null,
  created_at: "2025-01-15T10:00:00Z",
  updated_at: "version-1",
};

function openAccount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(
    () => ({ profile: useProfile(), update: useUpdateProfile(), theme: useUpdateTheme() }),
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    },
  ).result;
}

const saves = () =>
  rpc.mock.calls.filter(([name]) => name === "update_my_profile").map(([, args]) => args);

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: RAW_PROFILE, error: null });
});

it("sends only the fields that changed, and shows the profile the server has afterwards", async () => {
  const account = openAccount();
  await waitFor(() => expect(account.current.profile.data?.firstName).toBe("Maria"));

  rpc.mockResolvedValue({ data: { ...RAW_PROFILE, first_name: "Ana" }, error: null });
  account.current.update.mutate({ expectedUpdatedAt: "version-1", firstName: "Ana" });

  await waitFor(() => expect(account.current.profile.data?.firstName).toBe("Ana"));
  expect(saves()).toEqual([
    {
      p_expected_updated_at: "version-1",
      p_first_name: "Ana",
      p_last_name: undefined,
      p_avatar_url: undefined,
      p_theme_preference: undefined,
      p_clear_avatar_url: false,
    },
  ]);
});

it("says why the server refused the change", async () => {
  const account = openAccount();
  rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "permission denied" } });
  account.current.update.mutate({ expectedUpdatedAt: "version-1", firstName: "Ana" });
  await waitFor(() => expect(account.current.update.error).toMatchObject({ code: "forbidden" }));
});

it("changes the theme on the version the server has now, not the one in the cache", async () => {
  let version = "version-1";
  rpc.mockImplementation((name: string) => {
    if (name === "update_my_profile") version = `after ${version}`;
    return Promise.resolve({ data: { ...RAW_PROFILE, updated_at: version }, error: null });
  });
  const account = openAccount();
  await waitFor(() => expect(account.current.profile.isSuccess).toBe(true));

  version = "version-2";
  account.current.theme.mutate("dark");
  account.current.theme.mutate("light");

  await waitFor(() => expect(saves()).toHaveLength(2));
  expect(saves()).toMatchObject([
    { p_theme_preference: "dark", p_expected_updated_at: "version-2" },
    { p_theme_preference: "light", p_expected_updated_at: "after version-2" },
  ]);
});
