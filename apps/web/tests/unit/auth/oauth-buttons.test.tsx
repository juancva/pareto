import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockSignInWithOAuth } = vi.hoisted(() => ({ mockSignInWithOAuth: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signInWithOAuth: mockSignInWithOAuth } }),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_AUTH_PROVIDERS: "apple, github" } }));

import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { rememberShownTerms } from "@/lib/auth/shown-terms-cookie";

it("shows a button for each provider of the project", () => {
  render(<OAuthButtons shownVersions={null} />);
  const names = screen.getAllByRole("button").map((button) => button.textContent);
  expect(names).toEqual([expect.stringContaining("Apple"), expect.stringContaining("GitHub")]);
});

it("asks the provider to return to the host the person is on, where the PKCE verifier cookie lives", async () => {
  mockSignInWithOAuth.mockResolvedValue({ error: null });
  render(<OAuthButtons returnUrl="/portal/team" shownVersions={null} />);

  fireEvent.click(screen.getByRole("button", { name: /github/i }));

  await waitFor(() =>
    expect(mockSignInWithOAuth).toHaveBeenCalledExactlyOnceWith({
      provider: "github",
      options: { redirectTo: `${window.location.origin}/callback?next=%2Fportal%2Fteam` },
    }),
  );
  expect(screen.getByRole("button", { name: "Redirecting to GitHub" })).toBeDisabled();
});

describe("the terms next to the buttons", () => {
  afterEach(() => vi.restoreAllMocks());

  const clickGithub = async (shownVersions: string | null) => {
    cleanup();
    mockSignInWithOAuth.mockReset().mockResolvedValue({ error: null });
    const writeCookie = vi.spyOn(document, "cookie", "set");
    render(<OAuthButtons shownVersions={shownVersions} />);
    const mentionsTerms = screen.queryByText(/By continuing, you accept/) !== null;
    expect(writeCookie).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /github/i }));
    await waitFor(() => expect(mockSignInWithOAuth).toHaveBeenCalledOnce());
    return { mentionsTerms, writeCookie };
  };

  it("are shown, and the click keeps their versions for /callback in a cookie, never in the address", async () => {
    const { mentionsTerms, writeCookie } = await clickGithub("3,2");
    expect(mentionsTerms).toBe(true);
    expect(writeCookie).toHaveBeenCalledExactlyOnceWith(
      "shown-terms=3%2C2; Path=/callback; Max-Age=600; SameSite=Lax",
    );
    expect(writeCookie).toHaveBeenCalledBefore(mockSignInWithOAuth);
    const { redirectTo } = mockSignInWithOAuth.mock.calls[0]![0].options;
    expect(redirectTo).toBe(`${window.location.origin}/callback`);
  });

  it("are not mentioned before both pages are published", async () => {
    const { mentionsTerms, writeCookie } = await clickGithub(null);
    expect(mentionsTerms).toBe(false);
    expect(writeCookie).not.toHaveBeenCalled();
  });

  it("are the ones on screen at the click, also after a refresh of the open page", async () => {
    cleanup();
    mockSignInWithOAuth.mockReset().mockResolvedValue({ error: null });
    const writeCookie = vi.spyOn(document, "cookie", "set");
    const { rerender } = render(<OAuthButtons shownVersions={null} />);
    rerender(<OAuthButtons shownVersions="4,2" />);
    expect(screen.getByText(/By continuing, you accept/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /github/i }));
    await waitFor(() => expect(mockSignInWithOAuth).toHaveBeenCalledOnce());
    expect(writeCookie.mock.calls).toEqual([[expect.stringContaining("shown-terms=4%2C2;")]]);
  });

  it("travel only over https when the page did", () => {
    const writeCookie = vi.spyOn(document, "cookie", "set");
    rememberShownTerms("3,2", "https:");
    expect(writeCookie.mock.lastCall?.[0]).toMatch(/; Secure$/);
  });
});
