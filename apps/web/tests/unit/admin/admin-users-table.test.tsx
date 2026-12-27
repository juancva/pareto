import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc,
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: vi.fn(),
    realtime: { setAuth: vi.fn() },
    auth: {
      getClaims: async () => ({ data: null }),
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/admin/server-actions", () => ({ sendPasswordResetEmailAction: vi.fn() }));
vi.mock("@/components/admin/edit-user-dialog", () => ({ EditUserDialog: () => null }));
vi.mock("@/components/admin/reset-password-dialog", () => ({ ResetPasswordDialog: () => null }));
vi.mock("@/components/admin/user-status-dialog", () => ({ UserStatusDialog: () => null }));
vi.mock("@/components/admin/user-row-actions", () => ({ UserRowActions: () => null }));

import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RAW_ADMIN_USER, rawUsersPage } from "../../utils/raw-admin-user";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
window.scrollTo = vi.fn();
Element.prototype.scrollIntoView = vi.fn();
window.matchMedia = vi.fn().mockReturnValue({
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});

const user = (first_name: string) => ({
  ...RAW_ADMIN_USER,
  id: first_name,
  first_name,
  last_name: "Test",
});

const answer = (names: string[], total: number) =>
  rpc.mockResolvedValue(rawUsersPage(names.map(user), total));

function open(searchParams = "") {
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <AdminUsersTable currentUserId="me" />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

const header = (name: string) => screen.getByRole("columnheader", { name });
const expectLastRequest = (args: object) =>
  waitFor(() =>
    expect(rpc).toHaveBeenLastCalledWith("get_admin_users", expect.objectContaining(args)),
  );

beforeEach(() => {
  rpc.mockReset();
  answer(["Zoe", "Ada"], 42);
});

describe("AdminUsersTable", () => {
  it("shows a skeleton and then the rows in the order of the server", async () => {
    open("?sort-by=first_name&sort-dir=asc");
    expect(screen.getAllByRole("columnheader")).toHaveLength(7);
    await screen.findByText("Zoe Test");
    const [, first, second] = screen.getAllByRole("row");
    expect(first).toHaveTextContent("Zoe Test");
    expect(second).toHaveTextContent("Ada Test");
    expect(header("User")).toHaveAttribute("aria-sort", "ascending");
    expect(header("Role")).toHaveAttribute("aria-sort", "none");
    expect(header("Last login")).not.toHaveAttribute("aria-sort");
    expect(header("Last login")).toHaveClass("hidden", "lg:table-cell");
  });

  it("asks the server for the sort of the clicked header, from the first page", async () => {
    open("?page=2");
    fireEvent.click(await screen.findByRole("button", { name: "User" }));
    await expectLastRequest({ p_sort_by: "first_name", p_sort_dir: "asc", p_page: 1 });
    await waitFor(() => expect(header("User")).toHaveAttribute("aria-sort", "ascending"));
  });

  it.each([
    ["Go to next page", 3],
    ["Go to previous page", 1],
    ["Go to page 5", 5],
  ])("%s asks the server for that page", async (name, p_page) => {
    open("?page=2");
    expect(await screen.findByText("Showing 11 to 20 of 42 results")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name }));
    await expectLastRequest({ p_page, p_page_size: 10 });
  });

  it("shows the search of the address in the box", async () => {
    open("?search=zoe");
    await screen.findByText("Zoe Test");
    expect(screen.getByRole("textbox", { name: "Search users" })).toHaveValue("zoe");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Search users" })).toHaveValue(""),
    );
  });

  it.each(["?role=owner", "?status=banned"])("ignores the unknown filter %s", async (address) => {
    open(address);
    await expectLastRequest({ p_role: undefined, p_status: undefined });
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("starts at the first page when the page size changes", async () => {
    open("?page=2");
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "Rows per page" }), {
      key: "Enter",
    });
    fireEvent.keyDown(screen.getByRole("option", { name: "20" }), { key: "Enter" });
    await expectLastRequest({ p_page: 1, p_page_size: 20 });
  });

  it("goes to the last page when the URL asks for one that does not exist", async () => {
    open("?page=9");
    await expectLastRequest({ p_page: 5 });
    expect(await screen.findByRole("button", { name: "Go to next page" })).toBeDisabled();
  });

  it.each([
    ["", "No users yet."],
    ["?role=admin", "No users match your search or filters."],
  ])("with the filters '%s' an empty table says %s", async (searchParams, text) => {
    answer([], 0);
    open(searchParams);
    expect(await screen.findByRole("cell", { name: text })).toHaveAttribute("colspan", "7");
    expect(screen.getByText("No results")).toBeInTheDocument();
  });
});
