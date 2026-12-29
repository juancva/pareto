import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" } }));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/admin/server-actions", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdminUser } from "@repo/hooks";
import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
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
    [
      "password",
      <MagicLinkForm key="magic" onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />,
    ],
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

  const ada = { id: "ada", email: "ada@example.test", firstName: "Ada", lastName: "Lee" };
  it.each([
    [
      "New email address",
      <ChangeEmailDialog key="email" currentEmail="ada@example.test" open onOpenChange={vi.fn()} />,
    ],
    [
      "Current password",
      <ChangePasswordDialog key="password" email="ada@example.test" open onOpenChange={vi.fn()} />,
    ],
    [
      "First name",
      <EditUserDialog
        key="user"
        user={{ ...ada, appRole: "standard" } as AdminUser}
        currentUserId="me"
        onClose={vi.fn()}
      />,
    ],
  ])("keeps the focus on %s when a dialog is cancelled", (label, dialog) => {
    render(<QueryClientProvider client={new QueryClient()}>{dialog}</QueryClientProvider>);
    const field = screen.getByLabelText(label);
    field.focus();
    const movesTheFocus = fireEvent.mouseDown(screen.getByRole("button", { name: "Cancel" }));
    expect(movesTheFocus).toBe(false);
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
