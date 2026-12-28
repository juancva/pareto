import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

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

import { AdminAuditLogTable } from "@/components/admin/admin-audit-log-table";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollTo = vi.fn();
window.scrollTo = vi.fn();
Element.prototype.scrollIntoView = vi.fn();

type RpcArgs = { p_cursor?: string; p_action?: string; p_entity_type?: string };

const FIRST_PAGE = { row: "page.one", next: "cursor-1" };
const PAGE_AFTER: Record<string, { row: string; next: string | null }> = {
  "cursor-1": { row: "page.two", next: "cursor-2" },
  "cursor-2": { row: "page.three", next: null },
};

const auditRow = (action: string) => ({
  id: action,
  user_id: null,
  user_public_id: null,
  user_first_name: null,
  user_last_name: null,
  user_email: null,
  user_avatar_url: null,
  user_updated_at: null,
  action,
  entity_type: null,
  entity_id: null,
  before_data: { app_role: "standard" },
  after_data: { app_role: "admin" },
  ip_address: null,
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

function renderTable(searchParams: string) {
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider client={queryClient}>
        <AdminAuditLogTable />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

async function renderFirstPage(searchParams = "") {
  renderTable(searchParams);
  await answerAll();
  await screen.findByRole("row", { name: "View audit log: page.one" });
}

it.each(["org_0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10", ""])(
  "rejects invalid actor %s before requesting rows",
  async (actor) => {
    renderTable("?user-id=" + actor);
    expect(screen.getByRole("alert")).toHaveTextContent("This ID is not available");
    expect(mockRpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await vi.waitFor(() => expect(mockRpc).toHaveBeenCalled());
    await answerAll();
    await screen.findByRole("row", { name: "View audit log: page.one" });
  },
);

it.each(["?search=user_1111111111111111", "?user-id=user_1111111111111111"])(
  "says that the ID of %s is not available instead of showing an empty history",
  async (searchParams) => {
    const whenAsked = mockRpc.getMockImplementation();
    mockRpc.mockImplementation(async (name: string, args: Record<string, unknown>) =>
      args.p_search || args.p_user_public_id
        ? { data: null, error: { code: "UID01", message: "No user has this ID" } }
        : whenAsked?.(name, args),
    );
    renderTable(searchParams);
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("This ID is not available");
    expect(notice).toHaveTextContent("use the UUID that their audit entries keep");
    expect(screen.queryByText(/No audit logs/)).not.toBeInTheDocument();
    fireEvent.click(within(notice).getByRole("button", { name: "Clear filters" }));
    await vi.waitFor(() => expect(answerPending).toHaveLength(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await answerAll();
    await screen.findByRole("row", { name: "View audit log: page.one" });
  },
);

const next = () => screen.getByRole("button", { name: /next page/i });
const previous = () => screen.getByRole("button", { name: /previous page/i });
const currentPage = () =>
  screen.getAllByRole("button").find((button) => button.getAttribute("aria-current") === "page")
    ?.textContent;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  answerPending = [];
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
              total_count: args.p_cursor ? null : 3,
            },
            error: null,
          }),
        );
      }),
  );
});

describe("AdminAuditLogTable paging", () => {
  it("locks the entries of the previous page until the next one arrives", async () => {
    await renderFirstPage("?page-size=1");
    const entries = (name: string) => screen.getByRole("row", { name }).closest("tbody");
    fireEvent.click(next());
    expect(entries("View audit log: page.one")).toHaveAttribute("inert");
    expect(screen.getByText("Loading results…")).toHaveAttribute("role", "status");
    await answerAll();
    await screen.findByRole("row", { name: "View audit log: page.two" });
    expect(entries("View audit log: page.two")).not.toHaveAttribute("inert");
  });

  it("advances one page when Next is clicked twice before the page arrives", async () => {
    await renderFirstPage("?page-size=1");
    fireEvent.click(next());
    fireEvent.click(next());
    await answerAll();

    expect(await screen.findByRole("row", { name: "View audit log: page.two" })).toBeVisible();
    expect(currentPage()).toBe("2");

    fireEvent.click(previous());
    expect(screen.getByRole("row", { name: "View audit log: page.one" })).toBeVisible();
    expect(currentPage()).toBe("1");
    expect(previous()).toBeDisabled();
  });

  it("does not open the entry that lands under the second tap of a double tap", async () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(10_000);
    await renderFirstPage("?page-size=1");
    const row = () => screen.getByRole("row", { name: "View audit log: page.two" });
    fireEvent.click(next());
    await answerAll();
    await screen.findByRole("row", { name: "View audit log: page.two" });
    clock.mockReturnValue(10_250);
    fireEvent.click(row());
    expect(screen.queryByRole("dialog")).toBeNull();

    clock.mockReturnValue(10_600);
    fireEvent.click(row());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    clock.mockRestore();
  });

  it("can advance again once the page has arrived", async () => {
    await renderFirstPage("?page-size=1");
    fireEvent.click(next());
    await answerAll();
    await screen.findByRole("row", { name: "View audit log: page.two" });
    fireEvent.click(next());
    await answerAll();
    expect(await screen.findByRole("row", { name: "View audit log: page.three" })).toBeVisible();
    expect(currentPage()).toBe("3");
    expect(next()).toBeDisabled();
  });

  it("jumps from the last page to the first, and offers no page it has no cursor for", async () => {
    await renderFirstPage("?page-size=1");
    expect(screen.getByText("Showing 1 of 3 results")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to page 3" })).toBeDisabled();
    for (const row of ["page.two", "page.three"]) {
      fireEvent.click(next());
      await answerAll();
      await screen.findByRole("row", { name: `View audit log: ${row}` });
    }
    expect(screen.getByRole("button", { name: "Go to page 2" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Go to first page" }));
    expect(screen.getByRole("row", { name: "View audit log: page.one" })).toBeVisible();
    expect(currentPage()).toBe("1");
  });

  it("starts a changed filter at its first page, never at the old cursor", async () => {
    await renderFirstPage("?page-size=1&action=user.role_changed");
    fireEvent.click(next());
    await answerAll();
    expect(currentPage()).toBe("2");

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await answerAll();
    expect(currentPage()).toBe("1");
    expect(requests().filter((args) => !args.p_action)).toEqual([
      expect.objectContaining({ p_cursor: undefined }),
    ]);
  });
});

describe("AdminAuditLogTable filters", () => {
  it("ignores a damaged date in the address", async () => {
    await renderFirstPage("?date-from=abc&date-to=2026-01-31T04:59:59.999Z");
    expect(requests()).toEqual([
      expect.objectContaining({ p_date_from: undefined, p_date_to: "2026-01-31T04:59:59.999Z" }),
    ]);
  });

  it.each([
    ["Filter by action", "App Role Changed", { p_action: "user.role_changed" }],
    ["Filter by action", "Org Role Changed", { p_action: "organization.member_role_changed" }],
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

describe("AdminAuditLogTable detail", () => {
  const answerWith = (...rows: object[]) =>
    mockRpc.mockResolvedValue({
      data: { data: rows, has_more: false, next_cursor: null, total_count: rows.length },
      error: null,
    });
  const readAgain = () => act(() => queryClient.invalidateQueries());

  it("shows the current name of the person while it is open, and the last one if the entry leaves the page", async () => {
    const by = (user_first_name: string) => ({
      ...auditRow("page.one"),
      user_id: "ana",
      user_first_name,
      user_email: "ana@example.com",
    });
    answerWith(by("Ana"));
    await renderFirstPage();
    fireEvent.click(screen.getByRole("row", { name: "View audit log: page.one" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Ana");

    answerWith(auditRow("page.zero"), by("Anabel"));
    await readAgain();
    await vi.waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("Anabel"));

    answerWith(auditRow("page.zero"));
    await readAgain();
    await vi.waitFor(() => expect(screen.queryAllByRole("row", { hidden: true })).toHaveLength(2));
    expect(screen.getByRole("dialog")).toHaveTextContent("Anabel");
  });

  it("stays open over its table when a refresh fails", async () => {
    await renderFirstPage();
    fireEvent.click(screen.getByRole("row", { name: "View audit log: page.one" }));
    mockRpc.mockResolvedValue({ data: null, error: { code: "", message: "Failed to fetch" } });
    await readAgain();
    expect(await screen.findByText(/^Could not refresh the audit log/)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("page.one");
    expect(
      screen.getByRole("row", { name: "View audit log: page.one", hidden: true }),
    ).toBeInTheDocument();
  });

  it("names a deleted user by the ID the operator chose, in the table and in the detail", async () => {
    const id = "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";
    const deleted = { ...auditRow("page.one"), user_id: id };
    mockRpc.mockResolvedValue({
      data: { data: [deleted], has_more: false, next_cursor: null, total_count: 1 },
      error: null,
    });
    await renderFirstPage();
    const row = screen.getByRole("row", { name: "View audit log: page.one" });
    expect(row).toHaveTextContent("Deleted user");
    expect(row).toHaveTextContent(`user_${id}`);

    fireEvent.click(row);
    const detail = await screen.findByRole("dialog");
    expect(detail).toHaveTextContent("Deleted user");
    expect(detail).toHaveTextContent(`user_${id}`);
  });

  it("labels both snapshots and lets the keyboard scroll them", async () => {
    await renderFirstPage();
    fireEvent.click(screen.getByRole("row", { name: "View audit log: page.one" }));
    for (const [label, role] of [
      ["Before", "standard"],
      ["After", "admin"],
    ] as const) {
      const snapshot = screen.getByLabelText(label);
      expect(snapshot).toHaveTextContent(`"app_role": "${role}"`);
      expect(snapshot).toHaveAttribute("tabindex", "0");
    }
  });
});
