import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LoginForm } from "@/components/auth/login-form";
import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { SignUpForm } from "@/components/auth/sign-up-form";

const FORMS: [name: string, form: ReactElement][] = [
  ["login", <LoginForm supportEmail="help@example.test" key="login" shownVersions={null} />],
  ["sign up", <SignUpForm key="sign-up" shownVersions={null} />],
  ["forgot password", <ForgotPasswordForm key="forgot" />],
  [
    "magic link",
    <MagicLinkForm key="magic" onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />,
  ],
];

describe("a form sent before its script loads", () => {
  it.each(FORMS)("keeps what was typed in %s out of the address", (_name, form) => {
    expect(renderToString(form)).toMatch(/<form[^>]* method="post"/);
  });
});

it("an email without a domain gets the message of the app, not of the browser", async () => {
  render(<ForgotPasswordForm />);
  const email = screen.getByLabelText("Email");
  fireEvent.change(email, { target: { value: "maria" } });
  fireEvent.click(screen.getByRole("button", { name: "Send reset email" }));
  expect(await screen.findByText("Please enter a valid email")).toBeInTheDocument();
  expect(email).toHaveAttribute("aria-invalid", "true");
});
