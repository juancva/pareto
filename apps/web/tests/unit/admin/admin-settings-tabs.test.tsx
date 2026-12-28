import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/components/admin/settings-tabs/notifications-tab", () => ({
  NotificationsTabContent: () => "The notifications",
}));
vi.mock("@/components/admin/settings-tabs/general-tab", () => ({ GeneralTabContent: vi.fn() }));
vi.mock("@/components/admin/settings-tabs/sign-in-methods-card", () => ({
  SignInMethodsCard: vi.fn(),
}));
vi.mock("@/components/admin/settings-tabs/legal-tab", () => ({ LegalTabContent: () => null }));
vi.mock("@/lib/hooks/use-horizontal-overflow", () => ({ useHorizontalOverflow: () => false }));

import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";

it("shows the tab of the address and links to the others", () => {
  render(<AdminSettingsTabs activeTab="notifications" initialAppName="Acme" />);

  expect(screen.getByText("The notifications")).toBeInTheDocument();
  expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Notifications");
  expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("href"))).toEqual([
    "/admin/settings/general",
    "/admin/settings/notifications",
    "/admin/settings/legal",
  ]);
});
