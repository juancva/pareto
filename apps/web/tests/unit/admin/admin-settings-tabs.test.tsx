import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/components/admin/settings-tabs/sign-in-methods-card", () => ({
  SignInMethodsCard: () => "The sign-in methods",
}));
vi.mock("@/components/admin/settings-tabs/legal-tab", () => ({ LegalTabContent: () => null }));
vi.mock("@/lib/hooks/use-horizontal-overflow", () => ({ useHorizontalOverflow: () => false }));

import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";

it("shows the tab of the address and links to the others", () => {
  render(<AdminSettingsTabs activeTab="general" />);

  expect(screen.getByText("The sign-in methods")).toBeInTheDocument();
  expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("General");
  expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("href"))).toEqual([
    "/admin/settings/general",
    "/admin/settings/legal",
  ]);
});
