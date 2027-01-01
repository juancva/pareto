import { beforeEach, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { getClaims, rpc, browserRpc, logError, NavUserMenu } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
  browserRpc: vi.fn(),
  logError: vi.fn(),
  NavUserMenu: vi.fn((_props: object) => null),
}));

const { storage } = vi.hoisted(() => ({
  storage: {
    from: (bucket: string) => ({
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${bucket}/${path}` } }),
    }),
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims }, rpc, storage }),
}));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc: browserRpc, storage }) }));
vi.mock("@/lib/logging", () => ({ logError }));
vi.mock("@/components/auth/nav-user-menu", () => ({ NavUserMenu }));

vi.mock("next/link", () => ({
  default: (props: object) => <a data-keeps-the-old-cache {...props} />,
}));

import { profileKeys } from "@repo/hooks";
import { AuthButton } from "@/components/auth/auth-button";
import { RAW_PROFILE } from "../../utils/raw-profile";

const PROFILE = {
  ...RAW_PROFILE,
  first_name: "Ada",
  last_name: "Lovelace",
  email: "new@example.test",
  avatar_url: "ada.png",
  updated_at: "2026-01-01",
  app_role: "admin",
};

beforeEach(() => {
  vi.clearAllMocks();
  browserRpc.mockResolvedValue({ data: null, error: { message: "down", code: "XX000" } });
  getClaims.mockResolvedValue({ data: { claims: { sub: "user-1", email: "ada@example.test" } } });
});

const menuProps = () => NavUserMenu.mock.lastCall?.[0];

async function openPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const button = await AuthButton();
  await act(async () =>
    render(<QueryClientProvider client={client}>{button}</QueryClientProvider>),
  );
  return client;
}

it("shows the name and photo of the profile, with its email, which can be newer than the session", async () => {
  rpc.mockResolvedValue({ data: PROFILE, error: null });
  await openPage();
  expect(menuProps()).toMatchObject({
    user: {
      firstName: "Ada",
      lastName: "Lovelace",
      email: "new@example.test",
      avatarUrl: "https://cdn/avatars/ada.png",
    },
    role: "admin",
  });
});

it("shows a new name and email without a reload", async () => {
  rpc.mockResolvedValue({ data: PROFILE, error: null });
  const client = await openPage();
  const changed = { ...PROFILE, first_name: "Augusta", email: "newer@example.test" };
  browserRpc.mockResolvedValue({ data: changed, error: null });
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
  await vi.waitFor(() =>
    expect(menuProps()).toMatchObject({
      user: { firstName: "Augusta", email: "newer@example.test" },
      role: "admin",
    }),
  );
});

it.each([
  ["is deactivated", { data: { ...PROFILE, is_active: false }, error: null }],
  ["ends their session elsewhere", { data: null, error: { code: "28000", message: "ended" } }],
])("offers to log in when a person with the page open %s", async (_change, reply) => {
  rpc.mockResolvedValue({ data: PROFILE, error: null });
  const client = await openPage();
  expect(screen.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
  browserRpc.mockResolvedValue(reply);
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
  const login = await screen.findByRole("link", { name: "Log in" });
  expect(login).toHaveAttribute("href", "/login");
  expect(login).not.toHaveAttribute("data-keeps-the-old-cache");
});

it("falls back to the email and the standard role when the profile does not load", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "down", code: "XX000" } });
  await openPage();
  expect(menuProps()).toMatchObject({
    user: { firstName: null, lastName: null, email: "ada@example.test", avatarUrl: null },
    role: "standard",
  });
  expect(logError.mock.calls).toMatchObject([["auth/auth-button", "down", {}, { alert: true }]]);
});

it("alerts nobody of a person over the limit of calls", async () => {
  rpc.mockResolvedValue({
    data: null,
    error: { message: "rate_limit_exceeded", code: "rate_limit_exceeded" },
  });
  await openPage();
  expect(logError.mock.calls).toMatchObject([
    ["auth/auth-button", "rate_limit_exceeded", { code: "rate_limited" }, { alert: false }],
  ]);
});

it("offers to log in when the session ended elsewhere, without an error report", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "session ended", code: "28000" } });
  await openPage();
  expect(screen.getByRole("link", { name: "Log in" })).toBeInTheDocument();
  expect(NavUserMenu).not.toHaveBeenCalled();
  expect(logError).not.toHaveBeenCalled();
});

it("offers to log in when there is no session", async () => {
  getClaims.mockResolvedValue({ data: null });
  await openPage();
  expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  expect(NavUserMenu).not.toHaveBeenCalled();
});
