import { beforeEach, describe, expect, it, vi } from "vitest";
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

vi.mock("@/lib/hooks/use-horizontal-overflow", () => ({
  useHorizontalOverflow: () => false,
}));

const { profileQuery } = vi.hoisted(() => ({ profileQuery: vi.fn() }));
vi.mock("@repo/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/hooks")>()),
  useProfile: profileQuery,
}));
const loaded = (email: string) => ({ data: { email }, isPending: false, error: null });
beforeEach(() => profileQuery.mockReturnValue(loaded("user@example.test")));

import { AccountTabs } from "@/components/account/account-tabs";

it.each([
  ["profile", "Profile", "/admin/account"],
  ["security", "Security", "/portal/account"],
  ["appearance", "Appearance", "/portal/account"],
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

describe("the security tab", () => {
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

  it("shows the new address when the email changes in another tab", () => {
    const tabs = <AccountTabs activeTab="security" basePath="/portal/account" />;
    const { rerender } = render(tabs);
    expect(screen.getByText("user@example.test")).toBeInTheDocument();
    profileQuery.mockReturnValue(loaded("new@example.test"));
    rerender(<AccountTabs activeTab="security" basePath="/portal/account" />);
    expect(screen.getByText("new@example.test")).toBeInTheDocument();
  });

  it("offers a retry when the profile cannot be read", () => {
    const refetch = vi.fn();
    profileQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new Error("down"),
      refetch,
    });
    render(<AccountTabs activeTab="security" basePath="/portal/account" />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
