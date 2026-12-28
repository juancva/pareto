import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockSignInWithOtp } = vi.hoisted(() => ({ mockSignInWithOtp: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signInWithOtp: mockSignInWithOtp } }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { LoginToggle } from "@/components/auth/login-toggle";

const typeEmail = (value: string) =>
  fireEvent.change(screen.getByLabelText("Email"), { target: { value } });
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));

function openMagicLink(search = "") {
  window.history.replaceState(null, "", `/login?${search}`);
  render(<LoginToggle supportEmail="help@example.test" magicLinkEnabled shownVersions={null} />);
}

async function linkTargetFor(search: string): Promise<URL> {
  openMagicLink(search);
  press("Sign in without password");
  typeEmail("maria@example.test");
  press("Send magic link");
  await waitFor(() => expect(mockSignInWithOtp).toHaveBeenCalledOnce());
  return new URL(mockSignInWithOtp.mock.calls[0]![0].options.emailRedirectTo);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockSignInWithOtp.mockResolvedValue({ error: null });
});

it.each(["return-url", "returnUrl"])(
  "a magic link keeps the page asked for in %s",
  async (name) => {
    const target = await linkTargetFor(
      new URLSearchParams({ [name]: "/portal/team?a=1" }).toString(),
    );
    expect(target.origin + target.pathname).toBe("https://app.example.com/confirm");
    expect(Object.fromEntries(target.searchParams)).toEqual({ next: "/portal/team?a=1" });
  },
);

it.each(["https://evil.example", "//evil.example", "/\\evil.example"])(
  "a magic link never asks for %s",
  async (hostile) => {
    const target = await linkTargetFor(new URLSearchParams({ "return-url": hostile }).toString());
    expect(target.href).not.toContain("evil");
  },
);

it("keeps the typed email when the person changes the way to sign in, both ways", () => {
  openMagicLink();
  typeEmail("maria@example.test");
  press("Sign in without password");
  expect(screen.getByLabelText("Email")).toHaveValue("maria@example.test");

  typeEmail("ana@example.test");
  press("Use password instead");
  expect(screen.getByLabelText("Email")).toHaveValue("ana@example.test");
});

it("keeps the page asked for in the link to sign up", () => {
  openMagicLink(new URLSearchParams({ "return-url": "/portal/team?a=1" }).toString());
  const address = screen.getByRole("link", { name: "Sign up" }).getAttribute("href");
  expect(address).toBe("/sign-up?return-url=%2Fportal%2Fteam%3Fa%3D1");
});

it("never puts the typed email in the address of another page", () => {
  openMagicLink();
  typeEmail("maria@example.test");
  const addresses = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
  expect(addresses).toEqual(expect.arrayContaining(["/forgot-password", "/sign-up"]));
  expect(addresses.join()).not.toContain("maria");
});

it("keeps the email after the link was sent", async () => {
  await linkTargetFor("");
  fireEvent.click(await screen.findByRole("button", { name: "Use password instead" }));
  expect(screen.getByLabelText("Email")).toHaveValue("maria@example.test");
});
