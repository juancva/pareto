import { UsersIcon } from "lucide-react";
import { useState } from "react";
import { expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "@/components/data-table/data-table";

type Person = { id: string; name: string };

const ANA = { id: "ana", name: "Ana" };
const LUIS = { id: "luis", name: "Luis" };

function MarkButton({ name }: { name: string }) {
  const [isMarked, setIsMarked] = useState(false);
  return (
    <button aria-pressed={isMarked} onClick={() => setIsMarked(true)}>
      {name}
    </button>
  );
}

const COLUMNS: ColumnDef<Person>[] = [
  { id: "name", header: "Name", cell: ({ row }) => <MarkButton name={row.original.name} /> },
];

const ignore = () => undefined;

const tableOf = (people: Person[]) => (
  <DataTable
    columns={COLUMNS}
    data={people}
    isLoading={false}
    isShowingPreviousRows={false}
    emptyStates={{
      filtered: { title: "", description: "" },
      empty: { icon: UsersIcon, title: "", description: "" },
    }}
    hasActiveFilters={false}
    onClearFilters={ignore}
    pageCount={1}
    totalCount={people.length}
    pagination={{ pageIndex: 0, pageSize: 10 }}
    onPaginationChange={ignore}
  />
);

it("keeps what a person did in a row with that row when a live change moves it", () => {
  const { rerender } = render(tableOf([ANA, LUIS]));
  fireEvent.click(screen.getByRole("button", { name: "Ana" }));

  rerender(tableOf([LUIS, ANA]));

  expect(screen.getByRole("button", { name: "Ana", pressed: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "Luis", pressed: false })).toBeVisible();
});
