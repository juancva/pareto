import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));
vi.mock("@/lib/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/components/app-sidebar", async () => {
  const { useSidebar } = await import("@/components/ui/sidebar");
  return { AppSidebar: () => <p>The sidebar is {useSidebar().state}</p> };
});
vi.mock("@/components/site-header", async () => {
  const { SidebarTrigger } = await import("@/components/ui/sidebar");
  return { SiteHeader: () => <SidebarTrigger /> };
});

import { AppFrame } from "@/components/app-frame";

const frame = () => (
  <AppFrame appName="Acme" isSidebarOpen>
    The page
  </AppFrame>
);

it("keeps the sidebar as the person left it, also after bold text in an email", () => {
  usePathname.mockReturnValue("/admin/emails");
  const { rerender } = render(frame());
  fireEvent.click(screen.getByRole("button"));
  expect(screen.getByText("The sidebar is collapsed")).toBeVisible();

  usePathname.mockReturnValue("/admin/emails/welcome");
  rerender(frame());
  expect(screen.queryByText(/The sidebar is/)).toBeNull();
  fireEvent.keyDown(screen.getByText("The page"), { key: "b", metaKey: true });

  usePathname.mockReturnValue("/admin/emails");
  rerender(frame());
  expect(screen.getByText("The sidebar is collapsed")).toBeVisible();
});
