import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" } }));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LoginForm } from "@/components/auth/login-form";
import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { SignUpForm } from "@/components/auth/sign-up-form";

describe("a form sent before its script loads", () => {
  it.each([
    ["login", <LoginForm key="login" shownVersions={null} />],
    ["sign up", <SignUpForm key="sign-up" shownVersions={null} />],
    ["magic link", <MagicLinkForm key="magic" onSwitchToPassword={vi.fn()} />],
    ["forgot password", <ForgotPasswordForm key="forgot" />],
  ])("keeps what was typed in %s out of the address", (_name, form) => {
    const page = new DOMParser().parseFromString(renderToString(form), "text/html");
    expect(page.querySelector("form")?.getAttribute("method")).toBe("post");
  });
});
