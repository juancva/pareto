import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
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

type RpcArgs = { p_cursor?: string; p_action?: string };

const PAGE_AFTER: Record<string, { row: string; next: string | null }> = {
  first: { row: "page.one", next: "cursor-1" },
  "cursor-1": { row: "page.two", next: "cursor-2" },
  "cursor-2": { row: "page.three", next: null },
};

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

async function renderFirstPage(searchParams = "") {
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider client={new QueryClient()}>
        <AdminAuditLogTable />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  await answerAll();
  await screen.findByRole("row", { name: "View audit log: page.one" });
}

const next = () => screen.getByRole("button", { name: /next page/i });
const previous = () => screen.getByRole("button", { name: /previous page/i });
const currentPage = () =>
  screen.getAllByRole("button").find((button) => button.getAttribute("aria-current") === "page")
    ?.textContent;

beforeEach(() => {
  answerPending = [];
  mockRpc.mockReset().mockImplementation(
    (_name: string, args: RpcArgs) =>
      new Promise((resolve) => {
        const page = PAGE_AFTER[args.p_cursor ?? "first"];
        answerPending.push(() =>
          resolve({
            data: {
              data: [{ id: page.row, action: page.row, created_at: "2026-01-01T00:00:00Z" }],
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
