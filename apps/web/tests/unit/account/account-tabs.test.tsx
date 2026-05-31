/**
 * Unit tests for AccountTabs component.
 * Verifies that tab activation is prop-driven (not URL-query-driven) and that
 * each trigger navigates to the correct ${basePath}/${tab} URL.
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 * @dependencies next/navigation (mocked), heavy sub-components (mocked)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// ─── hoisted mock refs ─────────────────────────────────────────────────────────
const { mockRouterPush } = vi.hoisted(() => ({
  mockRouterPush: vi.fn(),
}));

// next/navigation: override only push; vitest.setup.ts handles the global mock
// but we need a controlled spy for push assertions.
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/admin/account/profile",
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));

// AccountTabs renders heavy sub-components that need their own providers/DB.
// Mock them as empty stubs — we only test the tab navigation logic here.
vi.mock("@/components/account/profile-form", () => ({
  ProfileForm: () => <div data-testid="profile-form" />,
}));
vi.mock("@/components/account/change-password-dialog", () => ({
  ChangePasswordDialog: () => <div data-testid="change-password-dialog" />,
}));
vi.mock("@/components/account/change-email-dialog", () => ({
  ChangeEmailDialog: () => <div data-testid="change-email-dialog" />,
}));
vi.mock("@/components/account/appearance-settings", () => ({
  AppearanceSettings: () => <div data-testid="appearance-settings" />,
}));

// useHorizontalOverflow returns false in jsdom (no real layout engine).
vi.mock("@/hooks/use-horizontal-overflow", () => ({
  useHorizontalOverflow: () => false,
}));

// ─── import component AFTER mocks ─────────────────────────────────────────────
import { AccountTabs } from "@/components/account/account-tabs";

// ─── tests ────────────────────────────────────────────────────────────────────

describe("AccountTabs — active tab from prop", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks the Profile tab as selected when activeTab='profile'", () => {
    render(<AccountTabs email="user@example.com" activeTab="profile" basePath="/admin/account" />);

    const profileTab = screen.getByRole("tab", { name: /profile/i });
    expect(profileTab).toHaveAttribute("data-state", "active");
  });

  it("marks the Security tab as selected when activeTab='security'", () => {
    render(
      <AccountTabs email="user@example.com" activeTab="security" basePath="/portal/account" />,
    );

    const securityTab = screen.getByRole("tab", { name: /security/i });
    expect(securityTab).toHaveAttribute("data-state", "active");
  });

  it("marks the Appearance tab as selected when activeTab='appearance'", () => {
    render(
      <AccountTabs email="user@example.com" activeTab="appearance" basePath="/admin/account" />,
    );

    const appearanceTab = screen.getByRole("tab", { name: /appearance/i });
    expect(appearanceTab).toHaveAttribute("data-state", "active");
  });
});

describe("AccountTabs — tab navigation pushes correct URL", () => {
  beforeEach(() => vi.clearAllMocks());

  it("navigates to basePath/profile when Profile tab is clicked (admin area)", async () => {
    render(<AccountTabs email="user@example.com" activeTab="security" basePath="/admin/account" />);

    await userEvent.click(screen.getByRole("tab", { name: /profile/i }));

    expect(mockRouterPush).toHaveBeenCalledWith("/admin/account/profile");
  });

  it("navigates to basePath/security when Security tab is clicked (portal area)", async () => {
    render(<AccountTabs email="user@example.com" activeTab="profile" basePath="/portal/account" />);

    await userEvent.click(screen.getByRole("tab", { name: /security/i }));

    expect(mockRouterPush).toHaveBeenCalledWith("/portal/account/security");
  });

  it("navigates to basePath/appearance when Appearance tab is clicked", async () => {
    render(<AccountTabs email="user@example.com" activeTab="profile" basePath="/portal/account" />);

    await userEvent.click(screen.getByRole("tab", { name: /appearance/i }));

    expect(mockRouterPush).toHaveBeenCalledWith("/portal/account/appearance");
  });
});

describe("AccountTabs — renders all three tab triggers", () => {
  it("always renders Profile, Security, and Appearance triggers", () => {
    render(<AccountTabs email="user@example.com" activeTab="profile" basePath="/admin/account" />);

    expect(screen.getByRole("tab", { name: /profile/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /security/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /appearance/i })).toBeInTheDocument();
  });
});
