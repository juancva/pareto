import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockSignInWithOAuth } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_AUTH_PROVIDERS = "github";
  return { mockSignInWithOAuth: vi.fn() };
});

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signInWithOAuth: mockSignInWithOAuth } }),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { OAuthButtons } from "@/components/auth/oauth-buttons";

it("asks the provider to return to the host the person is on, where the PKCE verifier cookie lives", async () => {
  mockSignInWithOAuth.mockResolvedValue({ error: null });
  render(<OAuthButtons returnUrl="/portal/team" />);

  fireEvent.click(screen.getByRole("button", { name: /github/i }));

  await waitFor(() =>
    expect(mockSignInWithOAuth).toHaveBeenCalledExactlyOnceWith({
      provider: "github",
      options: { redirectTo: `${window.location.origin}/callback?next=%2Fportal%2Fteam` },
    }),
  );
});
