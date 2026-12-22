import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/components/realtime/legal-pages-refresh", () => ({ LegalPagesRefresh: () => null }));
vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
        listener("PASSWORD_RECOVERY", { user: {} });
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      getSession: () => Promise.resolve({ data: { session: {} } }),
    },
  }),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: vi.fn() }));
vi.mock("@/lib/auth/confirm-action", () => ({ confirmEmailLinkAction: vi.fn() }));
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
import SignUpSuccessPage from "@/app/(auth)/sign-up-success/page";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { NavUserProfile } from "@/components/auth/nav-user-profile";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

const confirmPage = () =>
  ConfirmPage({ searchParams: Promise.resolve({ token_hash: "hash", type: "recovery" }) });

it.each([
  ["Confirm it’s you", confirmPage],
  ["Reset your password", async () => <UpdatePasswordForm />],
  ["Reset your password", async () => <ForgotPasswordForm />],
  ["Check your email", SignUpSuccessPage],
])("announces the heading %s once", async (title, page) => {
  render(await page());
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  expect(screen.getAllByText(title)).toHaveLength(1);
});

it("reads the email of a user without a name once", () => {
  render(
    <button type="button">
      <NavUserProfile
        user={{ firstName: null, lastName: null, email: "maria@example.com", avatarUrl: null }}
      />
    </button>,
  );
  expect(screen.getByRole("button", { name: "maria@example.com" })).toBeInTheDocument();
});
