import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";

import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { TaskDialog } from "@/components/task-dialog";
import { RichTextEditor } from "@/components/rich-text-editor";
import { SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SHORTCUT_OF_KEY } from "@/lib/shortcuts";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";

beforeAll(() => {
  stubEditorLayout();
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

const SidebarState = () => <output>{useSidebar().state}</output>;

const renderApp = (content?: ReactNode) =>
  render(
    <TooltipProvider>
      <SidebarProvider>
        <SidebarToggle />
        <SidebarState />
        {content}
      </SidebarProvider>
    </TooltipProvider>,
  );

it.each(["metaKey", "ctrlKey"])(
  "switches the sidebar with the key its button names",
  (modifier) => {
    renderApp();
    const named = screen.getByRole("button", { name: "Toggle sidebar" });
    const keys = named.getAttribute("aria-keyshortcuts")?.split(" ") ?? [];
    expect(keys).toEqual(["Meta+B", "Control+B"]);
    fireEvent.keyDown(document.body, { key: "b", [modifier]: true });
    expect(screen.getByRole("status")).toHaveTextContent("collapsed");
  },
);

const close = () => undefined;

it.each([
  [
    "dialog",
    <TaskDialog key="task" open title="Edit" description="A task" isBusy={false} onClose={close}>
      <input aria-label="Name" />
    </TaskDialog>,
  ],
  [
    "alertdialog",
    <ConfirmDialog key="confirm" title="Delete?" verb="Delete" onConfirm={close} onClose={close}>
      It is gone for good.
    </ConfirmDialog>,
  ],
  ["dialog", <AuditLogDetailSheet key="sheet" open entry={null} isOnPage onOpenChange={close} />],
])("leaves the sidebar behind an open %s as it was", (role, overlay) => {
  renderApp(overlay);
  fireEvent.keyDown(screen.getByRole(role), { key: "b", metaKey: true });
  expect(screen.getByRole("status", { hidden: true })).toHaveTextContent("expanded");
});

it("leaves the sidebar as it was while someone works in an editor", async () => {
  renderApp(<RichTextEditor label="Terms" content="" onChange={close} placeholder="" />);
  const textbox = await screen.findByRole("textbox", { name: "Terms" }, { timeout: 10_000 });
  fireEvent.keyDown(textbox, { key: "b", ctrlKey: true });
  fireEvent.keyDown(screen.getByRole("button", { name: "Lists" }), { key: "b", metaKey: true });
  expect(screen.getByText("expanded")).toBeInTheDocument();
});

it("takes no key that the browser, the system or the clipboard owns", () => {
  const owned = [..."acdefhjlmnopqrstvwxz", ",", "`", " "];
  expect(Object.keys(SHORTCUT_OF_KEY).filter((key) => owned.includes(key))).toEqual([]);
});
