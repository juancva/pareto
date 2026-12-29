import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, logError, requireActiveUser } = vi.hoisted(() => ({
  rpc: vi.fn(),
  logError: vi.fn(),
  requireActiveUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc: () => new Promise(() => {}) }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/logging", () => ({ logError }));
vi.mock("@/lib/auth/logout", () => ({ performLogout: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUser }));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: ReactNode }) => children,
}));

import { RAW_PROFILE } from "../../utils/raw-profile";
import Page from "@/app/(auth)/invitation/page";

const open = async () => {
  const page = await Page({ searchParams: Promise.resolve({ token: "c0de" }) });
  render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>);
};
beforeEach(() => {
  vi.clearAllMocks();
  requireActiveUser.mockResolvedValue({ profile: { ...RAW_PROFILE, email: "guest@example.test" } });
});

it("shows the invitation before the browser has read anything", async () => {
  const data = { organization_name: "Acme", org_role: "member", invited_by: "ada@example.test" };
  rpc.mockResolvedValue({ data, error: null });
  await open();
  expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  expect(rpc).toHaveBeenCalledExactlyOnceWith("get_my_invitation", { p_code: "c0de" });
  expect(requireActiveUser).toHaveBeenCalledExactlyOnceWith("/invitation?token=c0de");
});

it("explains a refusal instead of failing", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "INV02", message: "x" } });
  await open();
  expect(
    screen.getByRole("heading", { name: "This invitation is for another address" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/signed in as guest@example.test/)).toBeInTheDocument();
  expect(logError).not.toHaveBeenCalled();
});

it("reports any other failure and opens the error page", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
  await expect(open()).rejects.toMatchObject({ digest: expect.any(String) });
  expect(logError).toHaveBeenCalledOnce();
});
