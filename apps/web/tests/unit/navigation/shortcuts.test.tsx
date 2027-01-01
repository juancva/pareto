import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { TaskDialog } from "@/components/task-dialog";
import { RichTextEditor } from "@/components/rich-text-editor";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sidebar, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SHORTCUT_OF_KEY, useShortcutScope } from "@/lib/shortcuts";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";

beforeAll(() => {
  stubEditorLayout();
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

const DESKTOP_WIDTH = window.innerWidth;
afterEach(() => {
  window.innerWidth = DESKTOP_WIDTH;
});

const SidebarState = () => <output>{useSidebar().state}</output>;

function ShortcutScope() {
  useShortcutScope();
  return null;
}

const renderApp = (content?: ReactNode) =>
  render(
    <TooltipProvider>
      <SidebarProvider>
        <ShortcutScope />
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
const expectSidebarOpenAfterKeyOn = (element: Element) => {
  fireEvent.keyDown(element, { key: "b", metaKey: true });
  expect(screen.getByText("expanded")).toBeInTheDocument();
};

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
  expectSidebarOpenAfterKeyOn(screen.getByRole(role));
  expectSidebarOpenAfterKeyOn(document.body);
});

it("leaves the sidebar as it was while a list of options is open", () => {
  renderApp(
    <Select open>
      <SelectTrigger aria-label="Role" />
      <SelectContent>
        <SelectItem value="admin">Admin</SelectItem>
      </SelectContent>
    </Select>,
  );
  expectSidebarOpenAfterKeyOn(screen.getByRole("option"));
});

it("leaves the sidebar as it was while a menu is open", () => {
  renderApp(
    <DropdownMenu open>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Edit</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  );
  expectSidebarOpenAfterKeyOn(screen.getByRole("menu"));
});

it("closes the sidebar of a phone with the key that opened it", () => {
  window.innerWidth = 390;
  renderApp(<Sidebar />);
  fireEvent.keyDown(document.body, { key: "b", metaKey: true });
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "b", metaKey: true });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("leaves the sidebar as it was while someone works in an editor", async () => {
  renderApp(<RichTextEditor label="Terms" content="" onChange={close} placeholder="" />);
  const textbox = await screen.findByRole("textbox", { name: "Terms" }, { timeout: 10_000 });
  expectSidebarOpenAfterKeyOn(textbox);
  const lists = screen.getByRole("button", { name: "Lists" });
  expectSidebarOpenAfterKeyOn(lists);
});

it("lets the app hear a key of the editor that is no shortcut", async () => {
  renderApp(<RichTextEditor label="Terms" content="" onChange={close} placeholder="" />);
  const textbox = await screen.findByRole("textbox", { name: "Terms" }, { timeout: 10_000 });
  const heardByTheApp = vi.fn();
  window.addEventListener("keydown", heardByTheApp, { once: true });
  fireEvent.keyDown(textbox, { key: "s", metaKey: true });
  expect(heardByTheApp).toHaveBeenCalledOnce();
});

it("takes no key that the browser, the system or the clipboard owns", () => {
  const owned = [..."acdefghijlmnopqrstuvwxyz0123456789,.`-=+[] "];
  const keys = Object.keys(SHORTCUT_OF_KEY).map((key) => key.toLowerCase());
  expect(keys.filter((key) => owned.includes(key))).toEqual([]);
});
