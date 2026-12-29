import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
        listener("PASSWORD_RECOVERY", { user: { id: "user-1" } });
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      getSession: () => Promise.resolve({ data: { session: {} } }),
    },
  }),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/auth/redeem-confirm-link", () => ({ redeemConfirmLink: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/legal/published-documents", () => ({ getShownVersions: async () => null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () =>
    Promise.resolve({ auth: { getUser: () => Promise.resolve({ data: { user: null } }) } }),
}));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: ReactNode }) => children,
}));

import ConfirmPage from "@/app/(auth)/confirm/page";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { NavUserProfile } from "@/components/auth/nav-user-profile";
import { SignUpCodeStep } from "@/components/auth/sign-up-code-step";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

const confirmPage = () =>
  ConfirmPage({ searchParams: Promise.resolve({ token_hash: "hash", type: "recovery" }) });

const codeStep = async () => (
  <SignUpCodeStep
    email="maria@example.test"
    password="Str0ngPass!"
    onEmailProved={vi.fn()}
    onFinished={vi.fn()}
    onSessionLost={vi.fn()}
    onChangeEmail={vi.fn()}
  />
);

it.each([
  ["Confirm it’s you", confirmPage],
  ["Reset your password", async () => <UpdatePasswordForm />],
  ["Reset your password", async () => <ForgotPasswordForm />],
  ["Check your email", codeStep],
])("announces the heading %s once", async (title, page) => {
  render(await page());
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  expect(screen.getAllByText(title)).toHaveLength(1);
});

it("reads the email of a user without a name once", () => {
  render(
    <button type="button">
      <NavUserProfile
        user={{ firstName: null, lastName: null, email: "maria@example.test", avatarUrl: null }}
      />
    </button>,
  );
  expect(screen.getByRole("button", { name: "maria@example.test" })).toBeInTheDocument();
});
