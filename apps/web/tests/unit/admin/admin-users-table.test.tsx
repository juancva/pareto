import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc: withOnePendingInvitation(rpc),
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
vi.mock("@/components/admin/edit-user-dialog", () => ({
  EditUserDialog: ({ user }: { user: { firstName: string } | null }) =>
    user && <input aria-label={`Name of ${user.firstName}`} />,
}));
vi.mock("@/components/admin/reset-password-dialog", () => ({ ResetPasswordDialog: () => null }));
vi.mock("@/components/admin/user-status-dialog", () => ({ UserStatusDialog: () => null }));

import { adminUsersSearchParams } from "@/app/(app)/admin/users/search-params";
import { ManagedUsers } from "@/components/admin/managed-users";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ERROR_TEXT } from "@repo/db/errors";
import { RAW_ADMIN_USER, rawUsersPage, withOnePendingInvitation } from "../../utils/raw-admin-user";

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
  email: `${first_name}@example.test`,
  first_name,
  last_name: "Nolan",
});

const answer = (names: string[], total: number) =>
  rpc.mockResolvedValue(rawUsersPage(names.map(user), total));

const OFFLINE = { data: null, error: { code: "", message: "TypeError: Failed to fetch" } };

let queryClient: QueryClient;
const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();

const readAgain = () => act(() => queryClient.invalidateQueries());

function open(searchParams = "", beside: ReactNode = null) {
  render(
    <NuqsTestingAdapter
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
      hasMemory
      defaultOptions={{ history: "push" }}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ManagedUsers currentUserId="me" />
          {beside}
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

function BackToPageFour() {
  const [, setFilters] = useQueryStates(adminUsersSearchParams);
  return <button onClick={() => void setFilters({ role: null, page: 4 })}>Back to page 4</button>;
}

const header = (name: string) => screen.getByRole("columnheader", { name });
const expectLastRequest = (args: object) =>
  waitFor(() =>
    expect(rpc).toHaveBeenLastCalledWith("get_admin_users", expect.objectContaining(args)),
  );

const searchBox = () => screen.getByRole("textbox", { name: "Search users" });
const searchFor = (value: string) => fireEvent.change(searchBox(), { target: { value } });

const openMenuOf = async (name: string) =>
  fireEvent.keyDown(
    await screen.findByRole("button", { name: `Actions for ${name}@example.test` }),
    {
      key: "Enter",
    },
  );

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  rpc.mockReset();
  onUrlUpdate.mockReset();
  answer(["Zoe", "Ada"], 42);
});

afterEach(() => vi.useRealTimers());

describe("AdminUsersTable", () => {
  it("shows a skeleton and then the rows in the order of the server", async () => {
    open("?sort-by=first_name&sort-dir=asc");
    expect(screen.getAllByText("Loading")[0]).toBeInTheDocument();
    await screen.findByText("Zoe Nolan");
    const [, first, second] = screen.getAllByRole("row");
    expect(first).toHaveTextContent("Zoe Nolan");
    expect(second).toHaveTextContent("Ada Nolan");
    expect(header("User")).toHaveAttribute("aria-sort", "ascending");
    expect(header("Role")).toHaveAttribute("aria-sort", "none");
    expect(header("Last login")).not.toHaveAttribute("aria-sort");
    expect(header("Last login")).toHaveClass("hidden", "@4xl:table-cell");
    expect(header("Joined")).toHaveClass("@2xl:table-cell");
  });

  it("says beside the name, for a phone, that a user is deactivated", async () => {
    rpc.mockResolvedValue(rawUsersPage([{ ...user("Ana"), is_active: false }, user("Leo")], 2));
    open();
    expect(await screen.findByRole("cell", { name: /Ana.*Deactivated/ })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: /Leo Nolan/ })).not.toHaveTextContent("Deactivated");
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

  it("asks the server for the chosen role and status, from the first page", async () => {
    open("?page=2");
    await screen.findByText("Zoe Nolan");
    const choose = (filter: string, option: string) => {
      fireEvent.keyDown(screen.getByRole("combobox", { name: filter }), { key: "Enter" });
      fireEvent.keyDown(screen.getByRole("option", { name: option }), { key: "Enter" });
    };
    choose("Filter by role", "Admin");
    choose("Filter by status", "Deactivated");
    await expectLastRequest({ p_role: "admin", p_status: "deactivated", p_page: 1 });
  });

  it("sorts from the list of a phone, which has no headers", async () => {
    open("?page=2");
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "Sort by" }), { key: "Enter" });
    expect(screen.getAllByRole("option").map(({ textContent }) => textContent)).toEqual([
      "User",
      "Role",
      "Status",
      "Joined",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "User" }));
    await expectLastRequest({ p_sort_by: "first_name", p_sort_dir: "asc", p_page: 1 });
    fireEvent.click(await screen.findByRole("button", { name: "Ascending. Change to descending" }));
    await expectLastRequest({ p_sort_by: "first_name", p_sort_dir: "desc" });
  });

  it("reads a damaged sort as the default one, in the request and in the header", async () => {
    open("?sort-by=email&sort-dir=bad");
    await expectLastRequest({ p_sort_by: "created_at", p_sort_dir: "desc" });
    await screen.findByText("Zoe Nolan");
    expect(header("Joined")).toHaveAttribute("aria-sort", "descending");
  });

  it("searches from the first page, and never writes the text in the address", async () => {
    open("?page=2");
    await screen.findByText("Zoe Nolan");
    searchFor("zoe@example.test");
    await expectLastRequest({ p_search: "zoe@example.test", p_page: 1 });
    const searches = rpc.mock.calls.filter(([, args]) => args.p_search !== "");
    expect(searches).toHaveLength(1);
    expect(onUrlUpdate.mock.calls.map(([{ queryString }]) => queryString).join()).not.toContain(
      "zoe",
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(searchBox()).toHaveValue("");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull());
  });

  it("adds a step to the browser history for a page, not for a search or a corrected page", async () => {
    const steps = () => onUrlUpdate.mock.calls.map(([{ options }]) => options.history);
    open("?page=9");
    await screen.findByText("Showing 41 to 42 of 42 results");
    expect(steps()).toEqual(["replace"]);
    fireEvent.click(screen.getByRole("button", { name: "Go to previous page" }));
    await waitFor(() => expect(steps()).toEqual(["replace", "push"]));
    searchFor("zoe");
    await waitFor(() => expect(steps()).toEqual(["replace", "push", "replace"]));
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(steps()).toEqual(["replace", "push", "replace", "replace"]));
  });

  it.each(["zo", "zoe"])(
    "forgets the text %s, not searched yet, with the filters",
    async (text) => {
      open("?role=admin");
      await screen.findByText("Zoe Nolan");
      vi.useFakeTimers();
      searchFor(text);
      fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
      expect(searchBox()).toHaveValue("");
      await act(() => vi.advanceTimersByTimeAsync(350));
      expect(rpc.mock.calls.every(([, args]) => args.p_search === "")).toBe(true);
    },
  );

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

  it.each(["0", "-3", "2147483648", "many"])(
    "reads the impossible page %s as the first one",
    async (page) => {
      open(`?page=${page}`);
      await expectLastRequest({ p_page: 1 });
      expect(await screen.findByText("Showing 1 to 10 of 42 results")).toBeInTheDocument();
    },
  );

  it("keeps the requested page while the rows of the previous filter show", async () => {
    answer(["Zoe"], 1);
    open("?role=admin", <BackToPageFour />);
    await screen.findByText("Zoe Nolan");

    const reply = Promise.withResolvers<unknown>();
    rpc.mockReturnValue(reply.promise);
    fireEvent.click(screen.getByRole("button", { name: "Back to page 4" }));
    await screen.findByText("Loading results");
    await act(async () => reply.resolve(rawUsersPage([user("Eve")], 42)));
    expect(await screen.findByText("Showing 31 to 40 of 42 results")).toBeInTheDocument();
    expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_page: 4 });
  });

  it("goes to the last page when the URL asks for one that does not exist", async () => {
    open("?page=9");
    await expectLastRequest({ p_page: 5 });
    expect(await screen.findByRole("button", { name: "Go to next page" })).toBeDisabled();
  });

  it("offers to invite whoever a filter does not find, and keeps the way out of the filters", async () => {
    answer([], 0);
    open("?role=admin");
    const cell = await screen.findByRole("cell", { name: /No matching users/ });
    expect(within(cell).getByRole("button", { name: "Invite a user" })).toBeVisible();
    answer(["Zoe"], 1);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Zoe Nolan")).toBeInTheDocument();
    expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_role: undefined });
  });

  it.each([
    ["", "No users yet"],
    ["?role=admin", "No matching users"],
  ])("with the filters '%s' an empty table says %s", async (searchParams, text) => {
    answer([], 0);
    open(searchParams);
    expect(await screen.findByRole("cell")).toHaveAttribute("colspan", "7");
    expect(screen.getByRole("cell")).toHaveTextContent(text);
    expect(
      screen.getByText(new RegExp(`^${text}`), { selector: "[role=status]" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No results")).toBeNull();
  });

  it("opens the invitation from a list without users", async () => {
    answer([], 0);
    open();
    const cell = await screen.findByRole("cell", { name: /No users yet/ });
    fireEvent.click(within(cell).getByRole("button", { name: "Invite a user" }));
    expect(await screen.findByRole("dialog", { name: "Invite a user" })).toBeInTheDocument();
  });

  it("keeps the rows and the text of an open dialog when a refresh fails, and offers to retry", async () => {
    open();
    await openMenuOf("Zoe");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit user" }));
    fireEvent.change(await screen.findByLabelText("Name of Zoe"), { target: { value: "Zoey" } });

    rpc.mockResolvedValue(OFFLINE);
    await readAgain();
    expect(await screen.findByText(/^Could not refresh/)).toHaveTextContent(ERROR_TEXT.network);
    expect(screen.getByText("Zoe Nolan")).toBeInTheDocument();
    expect(screen.getByLabelText("Name of Zoe")).toHaveValue("Zoey");

    answer(["Zoe", "Eve"], 42);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Eve Nolan")).toBeInTheDocument();
    expect(screen.queryByText(/^Could not refresh/)).toBeNull();
    expect(screen.getByLabelText("Name of Zoe")).toHaveValue("Zoey");
  });

  it("keeps the search in reach when the first load of a search fails", async () => {
    rpc.mockResolvedValue(OFFLINE);
    open("?role=admin");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the users");
    answer(["Zoe"], 1);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Zoe Nolan")).toBeInTheDocument();
  });

  it("swaps the previous rows for a skeleton only when the new ones take long", async () => {
    open();
    await screen.findByText("Zoe Nolan");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rpc.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    await screen.findByText("Loading results");
    expect(screen.getByText("Zoe Nolan")).toBeInTheDocument();
    expect(document.querySelector("[data-slot=skeleton]")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(screen.queryByText("Zoe Nolan")).toBeNull();
    expect(document.querySelector("tbody [data-slot=skeleton]")).not.toBeNull();
  });

  it("opens the edition from the row, without its menu", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Zoe Nolan" }));
    expect(await screen.findByLabelText("Name of Zoe")).toBeInTheDocument();
  });

  it("locks the previous rows and says so until the rows of the new search arrive", async () => {
    open();
    await screen.findByText("Zoe Nolan");
    const rowsOf = (name: string) => screen.getByText(`${name} Nolan`).closest("tbody");
    expect(rowsOf("Zoe")).not.toHaveAttribute("inert");

    const reply = Promise.withResolvers<unknown>();
    rpc.mockReturnValue(reply.promise);
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(await screen.findByText("Loading results")).toHaveAttribute("role", "status");
    expect(rowsOf("Zoe")).toHaveAttribute("inert");

    await act(async () => reply.resolve(rawUsersPage([user("Eve")], 42)));
    expect(await screen.findByText("Eve Nolan")).toBeInTheDocument();
    await waitFor(() => expect(rowsOf("Eve")).not.toHaveAttribute("inert"));
    expect(screen.queryByText("Loading results")).toBeNull();
  });

  it("keeps an open menu on its person when someone else appears above", async () => {
    open();
    await openMenuOf("Zoe");
    await screen.findByRole("menu");
    answer(["Eve", "Zoe", "Ada"], 43);
    await readAgain();
    await screen.findByText("Eve Nolan");
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit user" }));
    expect(await screen.findByLabelText("Name of Zoe")).toBeInTheDocument();
  });

  it("keeps the page size in reach when every row fits, and hides it when no size changes anything", async () => {
    const everyRowFits = rawUsersPage([user("Zoe")], 42);
    rpc.mockResolvedValue({ ...everyRowFits, data: { ...everyRowFits.data, total_pages: 1 } });
    open("?page-size=50");
    expect(await screen.findByRole("combobox", { name: "Rows per page" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Go to next page" })).toBeNull();
    answer(["Zoe"], 10);
    await readAgain();
    await screen.findByText("Showing 1 to 10 of 10 results");
    expect(screen.queryByRole("combobox", { name: "Rows per page" })).toBeNull();
  });
});
