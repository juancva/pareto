import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";

const { mockRpc } = vi.hoisted(() => ({ mockRpc: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc: mockRpc,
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

import { ERROR_TEXT } from "@repo/db/errors";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminAuditLogTable } from "@/components/admin/admin-audit-log-table";
import { AUDIT_ACTION_OPTIONS } from "@/lib/audit/types";

Element.prototype.scrollTo = vi.fn();
window.scrollTo = vi.fn();
Element.prototype.scrollIntoView = vi.fn();

type RpcArgs = { p_cursor?: string; p_search?: string; p_action?: string; p_entity_type?: string };

const FIRST_PAGE = { row: "page.one", next: "cursor-1" };
const PAGE_AFTER: Record<string, { row: string; next: string | null }> = {
  "cursor-1": { row: "page.two", next: "cursor-2" },
  "cursor-2": { row: "page.three", next: null },
};

const auditRow = (action: string) => ({
  id: action,
  actor_public_id: null,
  actor_first_name: null,
  actor_last_name: null,
  actor_email: null,
  action,
  entity_type: null,
  entity_id: null,
  before_data: { app_role: "standard" },
  after_data: { app_role: "admin" },
  organization_public_id: null,
  created_at: "2026-01-01T00:00:00Z",
});

let queryClient: QueryClient;
let answerPending: Array<() => void> = [];

function requests(): RpcArgs[] {
  return mockRpc.mock.calls.map(([, args]) => args as RpcArgs);
}

async function answerAll() {
  await act(async () => {
    answerPending.forEach((answer) => answer());
    answerPending = [];
  });
}

const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();

function AddressBar() {
  const [page, setPage] = useQueryState("page");
  return (
    <input
      aria-label="Page in the address"
      value={page ?? ""}
      onChange={({ target }) => void setPage(target.value)}
    />
  );
}

function renderTable(searchParams: string) {
  render(
    <NuqsTestingAdapter
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
      hasMemory
      defaultOptions={{ history: "push" }}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AdminAuditLogTable />
        </TooltipProvider>
        <AddressBar />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

async function renderFirstPage(searchParams = "") {
  renderTable(searchParams);
  await answerAll();
  await screen.findByRole("row", { name: /page\.one/ });
}

it("shows an empty history for a filter that nothing matches, and a way out of it", async () => {
  const whenAsked = mockRpc.getMockImplementation();
  mockRpc.mockResolvedValue({
    data: { data: [], has_more: false, next_cursor: null, total_count: 0 },
    error: null,
  });
  renderTable("?action=user.logged_in");
  expect(await screen.findByRole("cell")).toHaveTextContent("No matching entries");
  expect(
    screen.getByText(/^No matching entries/, { selector: "[role=status]" }),
  ).toBeInTheDocument();
  mockRpc.mockImplementation((name: string, args: RpcArgs) => whenAsked?.(name, args));
  fireEvent.click(within(screen.getByRole("cell")).getByRole("button", { name: "Clear filters" }));
  await vi.waitFor(() => expect(answerPending).toHaveLength(1));
  await answerAll();
  await screen.findByRole("row", { name: /page\.one/ });
});

it("shows each action as plain text, and offers no sort that it cannot do", async () => {
  const actions = [...AUDIT_ACTION_OPTIONS, { value: "user.signup", label: "user.signup" }];
  mockRpc.mockResolvedValue({
    data: {
      data: actions.map(({ value }) => auditRow(value)),
      has_more: false,
      next_cursor: null,
      total_count: actions.length,
    },
    error: null,
  });
  renderTable("");
  const [, ...rows] = await vi.waitFor(() => {
    const found = screen.getAllByRole("row");
    expect(found).toHaveLength(actions.length + 1);
    return found;
  });
  rows.forEach((row, index) => {
    const { label } = actions[index]!;
    expect(within(row).getByRole("button")).toHaveTextContent(label);
    expect(within(row).getByRole("cell", { name: label })).toBeInTheDocument();
    expect(row.querySelector("[data-slot=badge]")).toBeNull();
  });
  expect(screen.queryByRole("combobox", { name: "Sort by" })).toBeNull();
});

it("says why the log does not load", async () => {
  const whenAsked = mockRpc.getMockImplementation();
  mockRpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Access denied" } });
  renderTable("");
  expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.forbidden);
  mockRpc.mockImplementation((name: string, args: RpcArgs) => whenAsked?.(name, args));
});

const next = () => screen.getByRole("button", { name: /next page/i });
const previous = () => screen.getByRole("button", { name: /previous page/i });
const page = (number: number) => screen.getByRole("button", { name: `Go to page ${number}` });
const searchBox = () => screen.getByRole("textbox", { name: "Search the audit log" });
const type = (value: string) => fireEvent.change(searchBox(), { target: { value } });

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  answerPending = [];
  onUrlUpdate.mockReset();
  mockRpc.mockReset().mockImplementation(
    (_name: string, args: RpcArgs) =>
      new Promise((resolve) => {
        const page = PAGE_AFTER[args.p_cursor ?? ""] ?? FIRST_PAGE;
        answerPending.push(() =>
          resolve({
            data: {
              data: [auditRow(page.row)],
              has_more: page.next !== null,
              next_cursor: page.next,
              total_count: args.p_cursor ? null : 30,
            },
            error: null,
          }),
        );
      }),
  );
});

const openEntryOf = (row: HTMLElement) => fireEvent.click(within(row).getByRole("button"));

describe("AdminAuditLogTable paging", () => {
  it("locks the entries of the previous page until the next one arrives", async () => {
    await renderFirstPage();
    const entries = (name: RegExp) => screen.getByRole("row", { name }).closest("tbody");
    fireEvent.click(next());
    expect(entries(/page\.one/)).toHaveAttribute("inert");
    expect(screen.getByText("Loading results")).toHaveAttribute("role", "status");
    expect(screen.queryByText(/^Showing/)).toBeNull();
    await answerAll();
    await screen.findByRole("row", { name: /page\.two/ });
    await vi.waitFor(() => expect(entries(/page\.two/)).not.toHaveAttribute("inert"));
  });

  it("advances one page when Next is clicked twice before the page arrives", async () => {
    await renderFirstPage();
    fireEvent.click(next());
    fireEvent.click(next());
    await answerAll();

    expect(await screen.findByRole("row", { name: /page\.two/ })).toBeVisible();

    fireEvent.click(previous());
    expect(screen.getByRole("row", { name: /page\.one/ })).toBeVisible();
    expect(previous()).toBeDisabled();
    expect(page(1)).toHaveAttribute("aria-current", "page");
  });

  it("does not open the entry that lands under the second tap of a double tap", async () => {
    await renderFirstPage();
    const rows = () => screen.getByRole("row", { name: /page\.two/ }).closest("tbody");
    fireEvent.click(next());
    await answerAll();
    await screen.findByRole("row", { name: /page\.two/ });
    expect(rows()).toHaveAttribute("inert");
    await vi.waitFor(() => expect(rows()).not.toHaveAttribute("inert"));
    fireEvent.click(previous());
    fireEvent.click(next());
    expect(rows()).toHaveAttribute("inert");
  });

  it("goes from the last page to the first, and offers only the pages it can reach", async () => {
    await renderFirstPage();
    expect(screen.getByText("Showing 1 to 1 of about 30 results")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /page \d/ })).toHaveLength(2);
    for (const row of ["page.two", "page.three"]) {
      fireEvent.click(next());
      await answerAll();
      await screen.findByRole("row", { name: new RegExp(row) });
    }
    expect(next()).toBeDisabled();
    expect(screen.getAllByRole("button", { name: /page \d/ })).toHaveLength(3);
    fireEvent.click(page(1));
    expect(screen.getByRole("row", { name: /page\.one/ })).toBeVisible();
    expect(previous()).toBeDisabled();
  });

  it("follows the page of the address back and forward, as far as it was reached", async () => {
    await renderFirstPage();
    for (const row of ["page.two", "page.three"]) {
      fireEvent.click(next());
      await answerAll();
      await screen.findByRole("row", { name: new RegExp(row) });
    }
    for (const [address, row] of [
      ["2", "page.two"],
      ["3", "page.three"],
      ["1", "page.one"],
    ] as const) {
      fireEvent.change(screen.getByLabelText("Page in the address"), {
        target: { value: address },
      });
      await answerAll();
      expect(await screen.findByRole("row", { name: new RegExp(row) })).toBeVisible();
    }
    fireEvent.click(next());
    fireEvent.change(screen.getByLabelText("Page in the address"), { target: { value: "3" } });
    expect(await screen.findByRole("row", { name: /page\.three/ })).toBeVisible();
  });

  it("starts at the first page when the address names one that this visit did not reach", async () => {
    await renderFirstPage("?page=3");
    expect(previous()).toBeDisabled();
    await vi.waitFor(() => expect(screen.getByLabelText("Page in the address")).toHaveValue(""));
    expect(onUrlUpdate.mock.calls.map(([{ options }]) => options.history)).toEqual(["replace"]);
  });

  it("claims a total only on the page that was counted", async () => {
    await renderFirstPage("?action=user.role_changed");
    expect(screen.getByText("Showing 1 to 1 of 30 results")).toBeInTheDocument();
    fireEvent.click(next());
    await answerAll();
    await screen.findByRole("row", { name: /page\.two/ });
    expect(screen.getByText("Showing 11 to 11")).toBeInTheDocument();
  });

  it("names each entry by its person, not only by its action", async () => {
    mockRpc.mockResolvedValue({
      data: {
        data: ["ana", "leo"].map((name) => ({
          ...auditRow("user.logged_in"),
          id: name,
          actor_public_id: name,
          actor_email: `${name}@example.test`,
        })),
        has_more: false,
        next_cursor: null,
        total_count: 2,
      },
      error: null,
    });
    renderTable("");
    expect(await screen.findByRole("row", { name: /ana@example\.test.*Logged in/ })).toBeVisible();
    expect(screen.getAllByRole("cell", { name: "ana@example.test" })).toHaveLength(1);
    expect(screen.getByRole("row", { name: /leo@example\.test.*Logged in/ })).toBeVisible();
  });

  it("starts a changed filter at its first page, never at the old cursor", async () => {
    await renderFirstPage("?action=user.role_changed");
    fireEvent.click(next());
    await answerAll();
    expect(previous()).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await answerAll();
    expect(previous()).toBeDisabled();
    expect(requests().filter((args) => !args.p_action)).toEqual([
      expect.objectContaining({ p_cursor: undefined }),
    ]);
  });
});

describe("AdminAuditLogTable search", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());
  const wait = () => act(() => vi.advanceTimersByTimeAsync(400));

  it("searches from the first page, and never writes the text in the address", async () => {
    await renderFirstPage();
    fireEvent.click(next());
    await answerAll();
    type("maria@example.test");
    await wait();
    await answerAll();
    expect(requests().at(-1)).toMatchObject({
      p_search: "maria@example.test",
      p_cursor: undefined,
    });
    expect(
      onUrlUpdate.mock.calls.map(([{ queryString, options }]) => [queryString, options.history]),
    ).toEqual([
      ["?page=2", "push"],
      ["", "replace"],
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(searchBox()).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it.each(["ma", "maria"])(
    "forgets the text %s, not searched yet, with the filters",
    async (text) => {
      await renderFirstPage("?action=user.role_changed");
      type(text);
      fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
      await wait();
      expect(searchBox()).toHaveValue("");
      expect(requests().every(({ p_search }) => p_search === undefined)).toBe(true);
    },
  );
});

describe("AdminAuditLogTable filters", () => {
  it("ignores a damaged date in the address", async () => {
    await renderFirstPage("?date-from=abc&date-to=2026-01-31T04:59:59.999Z");
    expect(requests()).toEqual([
      expect.objectContaining({ p_date_from: undefined, p_date_to: "2026-01-31T04:59:59.999Z" }),
    ]);
    const dates = screen.getByRole("button", {
      name: /^Filter by date range: Until Jan 3\d, 2026$/,
    });
    expect(dates).toHaveTextContent(/^Until Jan 3\d, 2026$/);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("button", { name: "Filter by date range" })).toHaveTextContent(
      "Pick a date range",
    );
  });

  it("asks up to the midnight that ends the chosen day, and still shows that day", async () => {
    await renderFirstPage();
    fireEvent.click(screen.getByRole("button", { name: "Filter by date range" }));
    const today = new Date();
    const midnightIn = (days: number) =>
      new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
    const dayButton = document.querySelector<HTMLElement>(
      `button[data-day="${midnightIn(0).toLocaleDateString()}"]`,
    );
    fireEvent.click(dayButton!);
    await answerAll();
    expect(requests().at(-1)).toMatchObject({
      p_date_from: midnightIn(0).toISOString(),
      p_date_to: midnightIn(1).toISOString(),
    });
    const shown = screen.getByText(/^\w{3} \d+, \d{4} - /).textContent ?? "";
    const [from, to] = shown.split(" - ");
    expect(to).toBe(from);
  });

  it.each([
    ["Filter by action", "App role changed", { p_action: "user.role_changed" }],
    [
      "Filter by action",
      "Organization role changed",
      { p_action: "organization.member_role_changed" },
    ],
    ["Filter by entity type", "Organization", { p_entity_type: "organization" }],
  ])("%s asks only for that filter, and All removes it", async (label, option, asked) => {
    const choose = async (name: string | RegExp) => {
      fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
      fireEvent.keyDown(screen.getByRole("option", { name }), { key: "Enter" });
      await answerAll();
    };
    const unfiltered = { p_action: undefined, p_entity_type: undefined };
    await renderFirstPage();
    expect(requests().at(-1)).toMatchObject(unfiltered);

    await choose(option);
    expect(requests().at(-1)).toMatchObject({ ...unfiltered, ...asked });
    expect(screen.getByRole("combobox", { name: label })).toHaveTextContent(option);

    await choose(/^All /);
    expect(screen.getByRole("combobox", { name: label })).toHaveTextContent(/^All /);
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });
});

it("ignores a retired action and entity type of an old link", async () => {
  await renderFirstPage("?action=user.signup&entity-type=team");
  expect(requests().at(-1)).toMatchObject({ p_action: undefined, p_entity_type: undefined });
  expect(screen.getByRole("combobox", { name: "Filter by action" })).toHaveTextContent(
    "All actions",
  );
  expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
});

describe("AdminAuditLogTable detail", () => {
  it("calls the entity by its name, in the table and in the detail", async () => {
    answerWith({ ...auditRow("page.one"), entity_type: "legal_page" });
    await renderFirstPage();
    const row = screen.getByRole("row", { name: /page\.one/ });
    expect(row).toHaveTextContent("Legal page");
    openEntryOf(row);
    expect(await screen.findByRole("dialog")).toHaveTextContent("Legal page");
  });

  const answerWith = (...rows: object[]) =>
    mockRpc.mockResolvedValue({
      data: { data: rows, has_more: false, next_cursor: null, total_count: rows.length },
      error: null,
    });
  const readAgain = () => act(() => queryClient.invalidateQueries());

  it("shows the current name of the person while it is open, and only their public ID if the entry leaves the page", async () => {
    const by = (actor_first_name: string) => ({
      ...auditRow("page.one"),
      actor_public_id: "user_7YWHMfk9JZe1LMQ5",
      actor_first_name,
      actor_email: "ana@example.test",
    });
    answerWith(by("Ana"));
    await renderFirstPage();
    openEntryOf(screen.getByRole("row", { name: /page\.one/ }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Ana");

    answerWith(auditRow("page.zero"), by("Anabel"));
    await readAgain();
    await vi.waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("Anabel"));

    answerWith(auditRow("page.zero"));
    await readAgain();
    await vi.waitFor(() => expect(screen.queryAllByRole("row", { hidden: true })).toHaveLength(2));
    expect(screen.getByRole("dialog")).toHaveTextContent("page.one");
    expect(screen.getByRole("dialog")).toHaveTextContent("user_7YWHMfk9JZe1LMQ5");
    expect(screen.getByRole("dialog")).not.toHaveTextContent(/Anabel|ana@example.test/);
  });

  it("names a deleted user by their public ID, in the table and in the detail", async () => {
    const publicId = "user_7YWHMfk9JZe1LMQ5";
    const deleted = { ...auditRow("page.one"), actor_public_id: publicId };
    mockRpc.mockResolvedValue({
      data: { data: [deleted], has_more: false, next_cursor: null, total_count: 1 },
      error: null,
    });
    await renderFirstPage();
    const row = screen.getByRole("row", { name: /page\.one/ });
    expect(row).toHaveTextContent("Deleted user");
    expect(row).toHaveTextContent(publicId);

    openEntryOf(row);
    const detail = await screen.findByRole("dialog");
    expect(detail).toHaveTextContent("Deleted user");
    expect(detail).toHaveTextContent(publicId);
  });

  it("says in which organization a person was changed", async () => {
    const organization_public_id = "org_7YWHMfk9JZe1LMQ5";
    answerWith({ ...auditRow("page.one"), organization_public_id });
    await renderFirstPage();
    openEntryOf(screen.getByRole("row", { name: /page\.one/ }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      `Organization${organization_public_id}`,
    );
  });

  it("names an organization that was changed only once", async () => {
    const organization_public_id = "org_7YWHMfk9JZe1LMQ5";
    const entity = { entity_type: "organization", entity_id: organization_public_id };
    answerWith({ ...auditRow("page.one"), ...entity, organization_public_id });
    await renderFirstPage();
    openEntryOf(screen.getByRole("row", { name: /page\.one/ }));
    const { textContent } = await screen.findByRole("dialog");
    expect(textContent?.split(organization_public_id)).toHaveLength(2);
  });

  it("labels both snapshots and lets the keyboard scroll them", async () => {
    await renderFirstPage();
    openEntryOf(screen.getByRole("row", { name: /page\.one/ }));
    for (const [label, role] of [
      ["Before", "standard"],
      ["After", "admin"],
    ] as const) {
      const snapshot = screen.getByRole("region", { name: label });
      expect(snapshot).toHaveTextContent(`"app_role": "${role}"`);
      expect(snapshot).toHaveAttribute("tabindex", "0");
    }
  });
});
