import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

vi.mock("@/components/account/profile-form", () => ({
  ProfileForm: () => <div data-testid="profile-form" />,
}));
vi.mock("@/components/account/change-password-dialog", () => ({
  ChangePasswordDialog: ({ open, onOpenChange }: DialogProps) =>
    open ? (
      <div role="dialog" aria-label="Change password">
        <button onClick={() => onOpenChange(false)}>Close</button>
      </div>
    ) : null,
}));
vi.mock("@/components/account/change-email-dialog", () => ({
  ChangeEmailDialog: ({ open, onOpenChange }: DialogProps) =>
    open ? (
      <div role="dialog" aria-label="Change email">
        <button onClick={() => onOpenChange(false)}>Close</button>
      </div>
    ) : null,
}));
vi.mock("@/components/account/appearance-settings", () => ({
  AppearanceSettings: () => <div data-testid="appearance-settings" />,
}));

vi.mock("@/hooks/use-horizontal-overflow", () => ({
  useHorizontalOverflow: () => false,
}));

import { AccountTabs } from "@/components/account/account-tabs";

describe("AccountTabs — active tab from prop", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks the Profile tab as selected when activeTab='profile'", () => {
    render(<AccountTabs email="user@example.test" activeTab="profile" basePath="/admin/account" />);

    const profileTab = screen.getByRole("tab", { name: /profile/i });
    expect(profileTab).toHaveAttribute("data-state", "active");
  });

  it("marks the Security tab as selected when activeTab='security'", () => {
    render(
      <AccountTabs email="user@example.test" activeTab="security" basePath="/portal/account" />,
    );

    const securityTab = screen.getByRole("tab", { name: /security/i });
    expect(securityTab).toHaveAttribute("data-state", "active");
  });

  it("marks the Appearance tab as selected when activeTab='appearance'", () => {
    render(
      <AccountTabs email="user@example.test" activeTab="appearance" basePath="/admin/account" />,
    );

    const appearanceTab = screen.getByRole("tab", { name: /appearance/i });
    expect(appearanceTab).toHaveAttribute("data-state", "active");
  });
});

describe("AccountTabs — tab triggers render correct hrefs (asChild+Link)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Profile trigger links to basePath/profile (admin area)", () => {
    render(
      <AccountTabs email="user@example.test" activeTab="security" basePath="/admin/account" />,
    );

    const profileTab = screen.getByRole("tab", { name: /profile/i });
    expect(profileTab).toHaveAttribute("href", "/admin/account/profile");
  });

  it("Security trigger links to basePath/security (portal area)", () => {
    render(
      <AccountTabs email="user@example.test" activeTab="profile" basePath="/portal/account" />,
    );

    const securityTab = screen.getByRole("tab", { name: /security/i });
    expect(securityTab).toHaveAttribute("href", "/portal/account/security");
  });

  it("Appearance trigger links to basePath/appearance", () => {
    render(
      <AccountTabs email="user@example.test" activeTab="profile" basePath="/portal/account" />,
    );

    const appearanceTab = screen.getByRole("tab", { name: /appearance/i });
    expect(appearanceTab).toHaveAttribute("href", "/portal/account/appearance");
  });
});

describe("AccountTabs — renders all three tab triggers", () => {
  it("always renders Profile, Security, and Appearance triggers", () => {
    render(<AccountTabs email="user@example.test" activeTab="profile" basePath="/admin/account" />);

    expect(screen.getByRole("tab", { name: /profile/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /security/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /appearance/i })).toBeInTheDocument();
  });
});

describe("AccountTabs — security", () => {
  it.each([
    ["change-password-trigger", "Change password"],
    ["change-email-trigger", "Change email"],
  ])("%s opens only its dialog, which can be closed", (trigger, dialog) => {
    render(
      <AccountTabs email="user@example.test" activeTab="security" basePath="/admin/account" />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByTestId(trigger));
    expect(screen.getByRole("dialog")).toHaveAccessibleName(dialog);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
