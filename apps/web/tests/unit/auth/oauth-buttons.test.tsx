import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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

function providersOfferedInEnvExample(): string[] {
  const envExample = readFileSync(join(__dirname, "../../../.env.example"), "utf8");
  const offered = envExample.match(/^# Supported values: ([a-z, ]+)/m)?.[1];
  if (!offered) throw new Error(".env.example no longer lists the OAuth providers");
  return offered.split(",").map((provider) => provider.trim());
}

it.each(providersOfferedInEnvExample())(
  "shows a button for %s, which .env.example offers",
  async (provider) => {
    cleanup();
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_AUTH_PROVIDERS", provider);
    const { OAuthButtons: ConfiguredButtons } = await import("@/components/auth/oauth-buttons");
    render(<ConfiguredButtons />);

    expect(screen.getByRole("button", { name: new RegExp(provider, "i") })).toBeDefined();
    vi.unstubAllEnvs();
  },
);
