import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "@/components/data-table/data-table";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
window.scrollTo = vi.fn();

type Person = { name: string; city: string };

const columns: ColumnDef<Person>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
  },
  { id: "city", accessorKey: "city", header: "City", enableSorting: false },
  { id: "phone", header: "Phone", cell: () => "555", meta: { hideBelowLg: true } },
];

const people: Person[] = [
  { name: "Zoe", city: "Cali" },
  { name: "Ada", city: "Neiva" },
];

const onPaginationChange = vi.fn();
const onSortingChange = vi.fn();

function renderTable(overrides: Partial<React.ComponentProps<typeof DataTable<Person, unknown>>>) {
  render(
    <DataTable
      columns={columns as ColumnDef<Person, unknown>[]}
      data={people}
      emptyMessage={{ filtered: "No match.", empty: "Nothing yet." }}
      hasActiveFilters={false}
      isLoading={false}
      pageCount={5}
      totalCount={42}
      pagination={{ pageIndex: 1, pageSize: 10 }}
      onPaginationChange={onPaginationChange}
      sorting={[]}
      onSortingChange={onSortingChange}
      {...overrides}
    />,
  );
}

const header = (name: string) => screen.getByRole("columnheader", { name });

beforeEach(() => vi.clearAllMocks());

describe("DataTable", () => {
  it("shows the rows in the order of the server, even when a sort is active", () => {
    renderTable({ sorting: [{ id: "name", desc: false }] });
    const [, first, second] = screen.getAllByRole("row");
    expect(within(first).getByText("Zoe")).toBeInTheDocument();
    expect(within(second).getByText("Ada")).toBeInTheDocument();
    expect(header("Name")).toHaveAttribute("aria-sort", "ascending");
    expect(header("City")).not.toHaveAttribute("aria-sort");
  });

  it("asks for the next sort instead of sorting", () => {
    renderTable({});
    expect(header("Name")).toHaveAttribute("aria-sort", "none");
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(onSortingChange).toHaveBeenCalledExactlyOnceWith([{ id: "name", desc: false }]);
  });

  it("hides the cells and the header of a column marked for large screens", () => {
    renderTable({});
    expect(header("Phone")).toHaveClass("hidden", "lg:table-cell");
    expect(screen.getAllByText("555")[0]).toHaveClass("hidden", "lg:table-cell");
  });

  it.each([
    ["Go to next page", { pageIndex: 2, pageSize: 10 }],
    ["Go to previous page", { pageIndex: 0, pageSize: 10 }],
    ["Go to page 5", { pageIndex: 4, pageSize: 10 }],
  ])("%s asks for that page", (name, page) => {
    renderTable({});
    expect(screen.getByText("Showing 11 to 20 of 42 results")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name }));
    expect(onPaginationChange).toHaveBeenLastCalledWith(page);
  });

  it("stops at the first and the last page", () => {
    renderTable({ pageCount: 2, pagination: { pageIndex: 1, pageSize: 10 } });
    expect(screen.getByRole("button", { name: "Go to next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Go to previous page" })).toBeEnabled();
  });

  it("goes back to the last page when the URL asks for one that no longer exists", () => {
    renderTable({ pagination: { pageIndex: 9, pageSize: 10 } });
    expect(onPaginationChange).toHaveBeenCalledExactlyOnceWith({ pageIndex: 4, pageSize: 10 });
    expect(screen.getByRole("button", { name: "Go to page 5" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("keeps the page of the URL while the page count is unknown", () => {
    renderTable({ data: [], pageCount: 0, totalCount: undefined });
    expect(onPaginationChange).not.toHaveBeenCalled();
  });

  it.each([
    [true, "No match."],
    [false, "Nothing yet."],
  ])("with active filters %s an empty table says %s", (hasActiveFilters, text) => {
    renderTable({ data: [], pageCount: 0, totalCount: 0, hasActiveFilters });
    expect(screen.getByRole("cell", { name: text })).toHaveAttribute("colspan", "3");
    expect(screen.getByText("No results")).toBeInTheDocument();
  });

  it("shows a skeleton of the same width while it loads", () => {
    renderTable({ isLoading: true });
    expect(screen.getAllByRole("columnheader")).toHaveLength(columns.length);
    expect(screen.queryByText("Zoe")).toBeNull();
  });
});
