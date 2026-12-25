import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { getClaims, rpc, logError, NavUserMenu } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
  logError: vi.fn(),
  NavUserMenu: vi.fn((_props: object) => null),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims },
    rpc,
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${bucket}/${path}` } }),
      }),
    },
  }),
}));
vi.mock("@/lib/logging", () => ({ logError }));
vi.mock("@/components/auth/nav-user-menu", () => ({ NavUserMenu }));

import { AuthButton } from "@/components/auth/auth-button";
import { RAW_PROFILE } from "../../utils/raw-profile";

const PROFILE = {
  ...RAW_PROFILE,
  first_name: "Ada",
  last_name: "Lovelace",
  email: "old@example.com",
  avatar_url: "ada.png",
  updated_at: "2026-01-01",
  app_role: "admin",
};

beforeEach(() => {
  vi.clearAllMocks();
  getClaims.mockResolvedValue({ data: { claims: { sub: "user-1", email: "ada@example.com" } } });
});

const menuProps = () => NavUserMenu.mock.calls[0]?.[0];

it("shows the name and photo of the profile, with the email of the session", async () => {
  rpc.mockResolvedValue({ data: PROFILE, error: null });
  render(await AuthButton());
  expect(menuProps()).toMatchObject({
    user: {
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      avatarUrl: "https://cdn/avatars/ada.png?v=2026-01-01",
    },
    role: "admin",
  });
});

it("has no photo when the profile has none", async () => {
  rpc.mockResolvedValue({ data: { ...PROFILE, avatar_url: null }, error: null });
  render(await AuthButton());
  expect(menuProps()).toMatchObject({ user: { firstName: "Ada", avatarUrl: null } });
});

it("falls back to the email and the standard role when the profile does not load", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "down", code: "XX000" } });
  render(await AuthButton());
  expect(menuProps()).toMatchObject({
    user: { firstName: null, lastName: null, email: "ada@example.com", avatarUrl: null },
    role: "standard",
  });
  expect(logError).toHaveBeenCalledOnce();
});

it("offers to log in when there is no session", async () => {
  getClaims.mockResolvedValue({ data: null });
  render(await AuthButton());
  expect(screen.getAllByRole("link", { name: "Log in" })[0]).toHaveAttribute("href", "/login");
  expect(NavUserMenu).not.toHaveBeenCalled();
});
