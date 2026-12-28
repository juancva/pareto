import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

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

describe("the first press on what is under an untouched form", () => {
  it.each([
    ["Sign up", <LoginForm supportEmail="help@example.test" key="login" shownVersions={null} />],
    [
      "Forgot your password?",
      <LoginForm supportEmail="help@example.test" key="login" shownVersions={null} />,
    ],
    ["Login", <SignUpForm key="sign-up" shownVersions={null} />],
    ["Login", <ForgotPasswordForm key="forgot" />],
    ["password", <MagicLinkForm key="magic" onSwitchToPassword={vi.fn()} />],
  ])("shows no error that would move %s", async (name, form) => {
    render(form);
    expect(screen.getByLabelText("Email")).toHaveFocus();
    const target = screen.getByText(new RegExp(name, "i"), {
      selector: "form a, form button:not([type=submit])",
    });
    await act(async () => {
      const movesTheFocus = fireEvent.mouseDown(target);
      if (movesTheFocus) target.focus();
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("lets the terms checkbox take the focus, so the keyboard works on it next", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    render(<SignUpForm shownVersions="terms:1" />);
    expect(fireEvent.mouseDown(screen.getByRole("checkbox"))).toBe(true);
  });
});
