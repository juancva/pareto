import type { RowData } from "@tanstack/react-table";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    hideBelowSm?: boolean;
    hideBelowLg?: boolean;
  }
}
