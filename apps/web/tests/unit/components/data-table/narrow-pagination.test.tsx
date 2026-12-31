import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { CursorPagination } from "@/components/data-table/cursor-pagination";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";

const shownOnNarrowScreens = () =>
  screen
    .getAllByRole("listitem")
    .filter((item) => !item.classList.contains("hidden"))
    .map((item) => item.textContent);

const offsetPage = (page: number, pageCount: number) => (
  <DataTablePagination
    pagination={{ pageIndex: page - 1, pageSize: 10 }}
    pageCount={pageCount}
    totalCount={pageCount * 10}
    onPaginationChange={vi.fn()}
  />
);

it.each([
  ["no total below the rows on screen", { currentCount: 10, totalCount: 3 }, "Showing 10 results"],
  ["no rows", { currentCount: 0, totalCount: 0 }, "No results"],
])("sums up %s", (_name, counts, summary) => {
  render(
    <CursorPagination
      isFirstPage={false}
      hasNext
      isTotalEstimated={false}
      pageSize={10}
      onPageSizeChange={vi.fn()}
      onGoToFirst={vi.fn()}
      onPrevious={vi.fn()}
      onNext={vi.fn()}
      {...counts}
    />,
  );
  expect(screen.getByText(summary)).toBeInTheDocument();
});

it.each([
  ["users, page 5 of 10", offsetPage(5, 10), "5"],
  ["users, page 1234 of 9999", offsetPage(1234, 9999), "1,234"],
])("%s: a narrow screen keeps only the current page number", (_name, pagination, current) => {
  render(pagination);
  expect(shownOnNarrowScreens()).toEqual(["Previous", current, "Next"]);
});
