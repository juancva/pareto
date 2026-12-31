import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

type DialogProps = { onClose: () => void };

vi.mock("@/components/account/profile-form", () => ({
  ProfileForm: () => <div data-testid="profile-form" />,
}));
vi.mock("@/components/account/change-password-dialog", () => ({
  ChangePasswordDialog: ({ onClose }: DialogProps) => (
    <div role="dialog" aria-label="Change password">
      <button onClick={onClose}>Close</button>
    </div>
  ),
}));
vi.mock("@/components/account/change-email-dialog", () => ({
  ChangeEmailDialog: ({ onClose }: DialogProps) => (
    <div role="dialog" aria-label="Change email">
      <button onClick={onClose}>Close</button>
    </div>
  ),
}));
vi.mock("@/components/account/appearance-settings", () => ({
  AppearanceSettings: () => <div data-testid="appearance-settings" />,
}));

vi.mock("@/lib/hooks/use-horizontal-overflow", () => ({
  useHorizontalOverflow: () => false,
}));

vi.mock("@repo/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/hooks")>()),
  useProfile: () => ({ data: { email: "user@example.test" }, isPending: false, error: null }),
}));

import { AccountTabs } from "@/components/account/account-tabs";

it.each([
  ["profile", "Profile", "/admin/account"],
  ["security", "Security", "/portal/account"],
] as const)(
  "at %s selects %s and links the three tabs under %s",
  (activeTab, selected, basePath) => {
    render(<AccountTabs activeTab={activeTab} basePath={basePath} />);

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

it.each([
  ["Change password", "Change password"],
  ["Change email address", "Change email"],
])("%s opens only its dialog, which can be closed", (trigger, dialog) => {
  render(<AccountTabs activeTab="security" basePath="/admin/account" />);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: trigger }));
  expect(screen.getByRole("dialog")).toHaveAccessibleName(dialog);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});
