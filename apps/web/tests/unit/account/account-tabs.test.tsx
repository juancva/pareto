import { describe, expect, it, vi } from "vitest";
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

it.each([
  ["profile", "Profile", "/admin/account"],
  ["security", "Security", "/portal/account"],
  ["appearance", "Appearance", "/portal/account"],
] as const)(
  "at %s selects %s and links the three tabs under %s",
  (activeTab, selected, basePath) => {
    render(<AccountTabs email="user@example.test" activeTab={activeTab} basePath={basePath} />);

    expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName(selected);
    expect(
      screen.getAllByRole("tab").map((tab) => [tab.textContent, tab.getAttribute("href")]),
    ).toEqual([
      ["Profile", `${basePath}/profile`],
      ["Security", `${basePath}/security`],
      ["Appearance", `${basePath}/appearance`],
    ]);
  },
);

describe("the security tab", () => {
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
