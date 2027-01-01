import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, signOut, getClaims, logError, requireActiveUserEvenUnnamed } = vi.hoisted(() => ({
  rpc: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
  getClaims: vi.fn(),
  logError: vi.fn(),
  requireActiveUserEvenUnnamed: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@repo/db", () => ({
  createClient: () => ({ rpc: () => new Promise(() => {}), auth: { signOut } }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc, auth: { getClaims } }),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError }));
vi.mock("@/lib/auth/logout", () => ({ performLogout: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUserEvenUnnamed }));

import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { profileKeys } from "@repo/hooks";
import { validateRedirectUrl } from "@/lib/auth/redirect";
import { RAW_PROFILE } from "../../utils/raw-profile";
import Page from "@/app/(auth)/invitation/page";

let browserCache: QueryClient;
const open = async (searchParams: { token?: string | string[] } = { token: "c0de" }) => {
  const page = await Page({ searchParams: Promise.resolve(searchParams) });
  return render(<QueryClientProvider client={browserCache}>{page}</QueryClientProvider>);
};
beforeEach(() => {
  vi.clearAllMocks();
  browserCache = new QueryClient();
  getClaims.mockResolvedValue({ data: { claims: { sub: "guest" } }, error: null });
  requireActiveUserEvenUnnamed.mockResolvedValue({
    profile: { ...RAW_PROFILE, email: "guest@example.test" },
  });
});

it("shows the invitation before the browser has read anything", async () => {
  const data = {
    workspace_name: "Acme",
    workspace_role: "member",
    invited_by: "ada@example.test",
    expires_at: "2099-01-01T12:00:00+00:00",
  };
  rpc.mockResolvedValue({ data, error: null });
  await open();
  expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  expect(rpc).toHaveBeenCalledExactlyOnceWith("get_my_invitation", { p_code: "c0de" });
});

it("hides the invitation and ends the session of a person who is deactivated meanwhile", async () => {
  rpc.mockResolvedValue({
    data: {
      workspace_name: "Acme",
      workspace_role: "member",
      invited_by: "ada@example.test",
      expires_at: "2099-01-01T12:00:00+00:00",
    },
    error: null,
  });
  await open();
  act(() =>
    browserCache.setQueryData<object>(profileKeys.mine(), (mine) => ({ ...mine, isActive: false })),
  );
  await waitFor(() => expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" }));
  expect(screen.queryByRole("heading", { name: "Join Acme" })).not.toBeInTheDocument();
});

it("reads no invitation for a session that the app refuses", async () => {
  const refused = new Error("refused");
  requireActiveUserEvenUnnamed.mockRejectedValue(refused);
  await expect(open()).rejects.toBe(refused);
  expect(rpc).not.toHaveBeenCalled();
});

it("explains a refusal instead of failing", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "INV02", message: "x" } });
  await open();
  expect(
    screen.getByRole("heading", { name: "This invitation is for another address" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/logged in as guest@example.test/)).toBeInTheDocument();
  expect(logError).not.toHaveBeenCalled();
});

it("reports any other failure and opens the error page", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
  await expect(open()).rejects.toMatchObject({ digest: expect.any(String) });
  expect(logError).toHaveBeenCalledOnce();
});

describe("without a session", () => {
  beforeEach(() => getClaims.mockResolvedValue({ data: null, error: null }));

  it("says that the person was invited, and asks the database for nothing", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "You were invited" })).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
    expect(requireActiveUserEvenUnnamed).not.toHaveBeenCalled();
  });

  it.each([
    ["Create account", "/sign-up"],
    ["Log in", "/login"],
  ])("%s brings the person back to this invitation", async (name, path) => {
    await open({ token: "a&b=c" });
    const href = screen.getByRole("link", { name }).getAttribute("href");
    const { pathname, searchParams } = new URL(href ?? "", "http://localhost");
    expect(pathname).toBe(path);
    expect(validateRedirectUrl(searchParams.get("return-url"))).toBe("/invitation?token=a%26b%3Dc");
  });

  it("shows the same text for any code, and never the code", async () => {
    const { container, unmount } = await open({ token: "a".repeat(64) });
    const text = container.textContent;
    unmount();
    for (const other of [{ token: "made-up" }, { token: "" }, { token: ["two", "codes"] }, {}]) {
      const page = await open(other);
      expect(page.container.textContent).toBe(text);
      page.unmount();
    }
    expect(text).not.toContain("aaaa");
    expect(text).not.toMatch(/organi[sz]ation/i);
  });
});

it("opens the error page when nobody can tell whether there is a session", async () => {
  getClaims.mockResolvedValue({ data: null, error: new AuthRetryableFetchError("", 503) });
  await expect(open()).rejects.toMatchObject({ code: "unavailable" });
  expect(logError).toHaveBeenCalledOnce();
  expect(rpc).not.toHaveBeenCalled();
});
