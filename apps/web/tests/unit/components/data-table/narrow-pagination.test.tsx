import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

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

function renderCursorPage(page: Partial<ComponentProps<typeof CursorPagination>>) {
  const go = { onGoToFirst: vi.fn(), onPrevious: vi.fn(), onNext: vi.fn() };
  render(
    <CursorPagination
      isFirstPage={false}
      hasNext
      currentCount={10}
      totalCount={25}
      isTotalEstimated={false}
      pageSize={10}
      onPageSizeChange={vi.fn()}
      {...go}
      {...page}
    />,
  );
  return go;
}

describe("a feed that only knows its neighbors", () => {
  it("offers the first, previous and next page, and no page number", () => {
    const go = renderCursorPage({});
    expect(shownOnNarrowScreens()).toEqual(["First", "Previous", "Next"]);
    fireEvent.click(screen.getByRole("button", { name: "Go to first page" }));
    expect(go.onGoToFirst).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Go to previous page" }));
    expect(go.onPrevious).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(go.onNext).toHaveBeenCalledOnce();
  });

  it("goes nowhere from a page that is the first and the last", () => {
    renderCursorPage({ isFirstPage: true, hasNext: false });
    for (const { textContent } of screen.getAllByRole("listitem")) {
      expect(screen.getByText(textContent ?? "")).toBeDisabled();
    }
  });

  it.each([
    ["the total", { totalCount: 25 }, "Showing 10 of 25 results"],
    [
      "an estimate",
      { totalCount: 1200, isTotalEstimated: true },
      "Showing 10 of about 1,200 results",
    ],
    ["no total below the rows on screen", { totalCount: 3 }, "Showing 10 results"],
    ["one row", { currentCount: 1, totalCount: undefined }, "Showing 1 result"],
    ["no rows", { currentCount: 0, totalCount: 0 }, "No results"],
  ])("sums up %s", (_name, page, summary) => {
    renderCursorPage(page);
    expect(screen.getByText(summary)).toBeInTheDocument();
  });
});

it.each([
  ["users, page 5 of 10", offsetPage(5, 10), "5"],
  ["users, first page of 3", offsetPage(1, 3), "1"],
  ["users, last page of 2", offsetPage(2, 2), "2"],
  ["users, last page of 10", offsetPage(10, 10), "10"],
  ["users, page 1234 of 9999", offsetPage(1234, 9999), "1,234"],
])("%s: a narrow screen keeps only the current page number", (_name, pagination, current) => {
  render(pagination);
  expect(shownOnNarrowScreens()).toEqual(["Previous", current, "Next"]);
});
