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

const cursorPage = (page: number, pageCount: number) => (
  <CursorPagination
    pageIndex={page - 1}
    hasNext
    onPrevious={vi.fn()}
    onNext={vi.fn()}
    onGoToFirst={vi.fn()}
    currentCount={10}
    totalCount={pageCount * 10}
    isTotalEstimated={false}
    pageSize={10}
    onPageSizeChange={vi.fn()}
  />
);

it("counts the page on screen and the next one when the estimate is lower", () => {
  render(cursorPage(3, 2));
  expect(screen.getByRole("button", { name: "Go to page 3" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByRole("button", { name: "Go to page 4" })).toBeEnabled();
});

it.each([
  ["users, page 5 of 10", offsetPage(5, 10), "5"],
  ["users, first page of 3", offsetPage(1, 3), "1"],
  ["users, last page of 2", offsetPage(2, 2), "2"],
  ["users, last page of 10", offsetPage(10, 10), "10"],
  ["users, page 1234 of 9999", offsetPage(1234, 9999), "1,234"],
  ["audit log, page 5 of 10", cursorPage(5, 10), "5"],
])("%s: a narrow screen keeps only the current page number", (_name, pagination, current) => {
  render(pagination);
  expect(shownOnNarrowScreens()).toEqual(["Previous", current, "Next"]);
});
