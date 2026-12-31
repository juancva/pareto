import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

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
  ["a total below the rows on screen", 10, 3, "Showing 11 to 20"],
  ["no known total", 10, undefined, "Showing 11 to 20"],
  ["an estimated total", 4, 30, "Showing 11 to 14 of about 30 results"],
])("sums up a log with %s", (_name, rowCount, totalCount, summary) => {
  render(
    <DataTablePagination
      pagination={{ pageIndex: 1, pageSize: 10 }}
      pageCount={3}
      totalCount={totalCount}
      shownByCursor={{ rowCount, isTotalEstimated: true }}
      onPaginationChange={vi.fn()}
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
