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

import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { LoginForm } from "@/components/auth/login-form";
import { SignUpForm } from "@/components/auth/sign-up-form";

describe("the first press on what is under an untouched form", () => {
  it("shows no error that would move a link of the form", async () => {
    render(<LoginForm supportEmail="help@example.test" shownVersions={null} />);
    const email = screen.getByLabelText("Email");
    expect(email).toHaveFocus();
    const target = screen.getByRole("link", { name: "Sign up" });
    await act(async () => {
      const movesTheFocus = fireEvent.mouseDown(target);
      if (movesTheFocus) target.focus();
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(email).toHaveFocus();
  });

  it("keeps the focus when a dialog is cancelled", () => {
    render(<ChangeEmailDialog currentEmail="ada@example.test" onClose={vi.fn()} />);
    expect(fireEvent.mouseDown(screen.getByRole("button", { name: "Cancel" }))).toBe(false);
  });

  it("lets the terms checkbox take the focus, so the keyboard works on it next", () => {
    render(<SignUpForm shownVersions="terms:1" />);
    expect(fireEvent.mouseDown(screen.getByRole("checkbox"))).toBe(true);
  });
});
