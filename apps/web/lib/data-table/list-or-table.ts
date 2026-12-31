import type { ColumnDef } from "@tanstack/react-table";

export const TABLE_ONLY_HEADER = "hidden @2xl:table-header-group";

export const ONLY_IN_LIST = "@2xl:hidden";
export const ONLY_IN_TABLE = "@max-2xl:hidden";

const SHOWN_FROM = {
  table: "hidden @2xl:table-cell",
  "wide-table": "hidden @4xl:table-cell",
};

export function cellClassOf<TData, TValue>({ meta }: ColumnDef<TData, TValue>) {
  return meta?.showsFrom && SHOWN_FROM[meta.showsFrom];
}

export function isSortable<TData, TValue>(column: ColumnDef<TData, TValue>) {
  const readsAValue = "accessorKey" in column || "accessorFn" in column;
  return readsAValue && column.enableSorting !== false;
}

export function cellClassesOf<TData, TValue>(columns: ColumnDef<TData, TValue>[]) {
  return columns.map((column) => cellClassOf(column));
}
